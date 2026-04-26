import { Client as SshClient } from "ssh2";
import { WebSocketServer } from "ws";

import { verifyAccessToken } from "./common/utils/jwt.utils.js";
import { findUserById, getSessionById, updateSession } from "./db.js";
import { readSshPrivateKeyMeta } from "./readSshPrivateKey.js";

function safeSend(ws, payload) {
    if (ws.readyState === 1) {
        ws.send(JSON.stringify(payload));
    }
}

function parseSessionId(rawValue) {
    const parsed = Number(rawValue);
    if (!Number.isInteger(parsed) || parsed <= 0) {
        return null;
    }
    return parsed;
}

function getPublicIp(droplet) {
    const networks = droplet?.networks?.v4 || [];
    const publicNetwork = networks.find((network) => network.type === "public");
    return publicNetwork?.ip_address || null;
}

function attachMockTerminal(ws, session) {
    safeSend(ws, { type: "ready" });
    safeSend(ws, { type: "output", data: "\u001b[1;32mConnected (mock terminal)\u001b[0m\r\n" });
    safeSend(
        ws,
        {
            type: "output",
            data: `Session #${session.id} • Droplet ${session.droplet_ip}\r\nType 'help' for commands.\r\n\r\n$ `
        }
    );

    let buffer = "";
    ws.on("message", (raw) => {
        let parsed;
        try {
            parsed = JSON.parse(raw.toString());
        } catch {
            return;
        }

        if (parsed?.type !== "input" || typeof parsed.data !== "string") {
            return;
        }

        for (const chunk of parsed.data) {
            if (chunk === "\r") {
                safeSend(ws, { type: "output", data: "\r\n" });
                const command = buffer.trim().toLowerCase();
                if (command === "help") {
                    safeSend(
                        ws,
                        {
                            type: "output",
                            data: "Available commands: help, clear, exit\r\n"
                        }
                    );
                } else if (command === "clear") {
                    safeSend(ws, { type: "output", data: "\u001b[2J\u001b[H" });
                } else if (command === "exit") {
                    safeSend(ws, { type: "output", data: "Closing terminal...\r\n" });
                    ws.close(1000, "Terminal closed");
                    return;
                } else if (command) {
                    safeSend(
                        ws,
                        {
                            type: "output",
                            data: `mock: command '${buffer.trim()}' received\r\n`
                        }
                    );
                }

                buffer = "";
                safeSend(ws, { type: "output", data: "$ " });
                continue;
            }

            if (chunk === "\u0003") {
                buffer = "";
                safeSend(ws, { type: "output", data: "^C\r\n$ " });
                continue;
            }

            if (chunk === "\u007f") {
                if (buffer.length > 0) {
                    buffer = buffer.slice(0, -1);
                    safeSend(ws, { type: "output", data: "\b \b" });
                }
                continue;
            }

            buffer += chunk;
            safeSend(ws, { type: "output", data: chunk });
        }
    });
}

function attachSshTerminal(ws, env, session) {
    let privateKey;
    try {
        const meta = readSshPrivateKeyMeta(env);
        privateKey = meta.key;
    } catch (error) {
        safeSend(ws, {
            type: "error",
            message: `Unable to load SSH private key: ${error.message}`
        });
        ws.close(1011, "SSH key load failed");
        return;
    }

    if (!privateKey) {
        safeSend(ws, {
            type: "error",
            message:
                "The server has no usable SSH private key. On the machine running the API, use the private key " +
                "that matches the public key in DO_SSH_KEYS: put it in ~/.ssh/id_ed25519 (or id_rsa), or set " +
                "DO_SSH_PRIVATE_KEY or DO_SSH_PRIVATE_KEY_PATH. End users do not set this; it is a one-time " +
                "server setup for whoever hosts Digi Wrapper."
        });
        ws.close(1011, "SSH key missing");
        return;
    }

    const ssh = new SshClient();
    let shell = null;

    const closeSsh = () => {
        if (shell) {
            shell.end();
            shell = null;
        }
        ssh.end();
    };

    ws.on("close", closeSsh);

    ws.on("message", (raw) => {
        let parsed;
        try {
            parsed = JSON.parse(raw.toString());
        } catch {
            return;
        }

        if (parsed?.type === "input" && typeof parsed.data === "string" && shell) {
            shell.write(parsed.data);
            return;
        }

        if (
            parsed?.type === "resize" &&
            typeof parsed.cols === "number" &&
            typeof parsed.rows === "number" &&
            shell
        ) {
            shell.setWindow(parsed.rows, parsed.cols, 0, 0);
        }
    });

    ssh.on("ready", () => {
        ssh.shell(
            {
                term: "xterm-256color",
                cols: 120,
                rows: 32
            },
            (error, stream) => {
                if (error) {
                    safeSend(ws, { type: "error", message: `Failed to open shell: ${error.message}` });
                    ws.close(1011, "Shell open failed");
                    return;
                }

                shell = stream;
                safeSend(ws, { type: "ready" });

                stream.on("data", (chunk) => {
                    safeSend(ws, { type: "output", data: chunk.toString("utf8") });
                });

                stream.on("close", () => {
                    safeSend(ws, { type: "info", message: "SSH session closed" });
                    ws.close(1000, "SSH closed");
                });

                stream.stderr.on("data", (chunk) => {
                    safeSend(ws, { type: "output", data: chunk.toString("utf8") });
                });
            }
        );
    });

    ssh.on("error", (error) => {
        safeSend(ws, { type: "error", message: `SSH connection failed: ${error.message}` });
        ws.close(1011, "SSH connection failed");
    });

    ssh.on("close", () => {
        if (ws.readyState === 1) {
            safeSend(ws, { type: "info", message: "SSH connection closed" });
            ws.close(1000, "SSH closed");
        }
    });

    ssh.connect({
        host: session.droplet_ip,
        port: env.DO_SSH_PORT,
        username: env.DO_SSH_USER,
        privateKey,
        passphrase: env.DO_SSH_KEY_PASSPHRASE || undefined,
        readyTimeout: 20_000
    });
}

async function resolveSession({ token, sessionId, doClient, env }) {
    let decoded;
    try {
        decoded = verifyAccessToken(token);
    } catch {
        return { error: "Invalid access token", code: 1008 };
    }

    const user = await findUserById(decoded.id);
    if (!user) {
        return { error: "User no longer exists", code: 1008 };
    }

    const parsedSessionId = parseSessionId(sessionId);
    if (!parsedSessionId) {
        return { error: "Invalid session id", code: 1008 };
    }

    let session = await getSessionById(parsedSessionId);
    if (!session) {
        return { error: "Session not found", code: 1008 };
    }

    if (session.user_id !== user.id) {
        return { error: "Forbidden session access", code: 1008 };
    }

    if (session.status !== "ready") {
        return { error: "Session is not ready for terminal access", code: 1008 };
    }

    if (!session.droplet_ip) {
        if (env.DO_MOCK) {
            session = await updateSession(session.id, { droplet_ip: "203.0.113.10" });
        } else if (session.droplet_id) {
            try {
                const droplet = await doClient.getDroplet(session.droplet_id);
                const resolvedIp = getPublicIp(droplet);
                if (!resolvedIp) {
                    return {
                        error: "Droplet public IP is not assigned yet. Retry in a few seconds.",
                        code: 1008
                    };
                }
                session = await updateSession(session.id, { droplet_ip: resolvedIp });
            } catch (error) {
                return {
                    error: `Unable to resolve droplet IP: ${error.message}`,
                    code: 1011
                };
            }
        } else {
            return { error: "Session has no droplet id", code: 1008 };
        }
    }

    if (!session?.droplet_ip) {
        return { error: "Session is not ready for terminal access", code: 1008 };
    }

    return { session };
}

function startTerminalGateway({ server, env, doClient }) {
    const wss = new WebSocketServer({ noServer: true });

    server.on("upgrade", (request, socket, head) => {
        const url = new URL(request.url || "", `http://${request.headers.host}`);
        if (url.pathname !== "/ws/terminal") {
            socket.destroy();
            return;
        }

        wss.handleUpgrade(request, socket, head, (ws) => {
            wss.emit("connection", ws, request);
        });
    });

    wss.on("connection", async (ws, request) => {
        const url = new URL(request.url || "", `http://${request.headers.host}`);
        const token = String(url.searchParams.get("token") || "");
        const sessionId = url.searchParams.get("sessionId");

        if (!token) {
            safeSend(ws, { type: "error", message: "Missing access token" });
            ws.close(1008, "Token missing");
            return;
        }

        const resolved = await resolveSession({ token, sessionId, doClient, env });
        if (!("session" in resolved)) {
            safeSend(ws, { type: "error", message: resolved.error });
            ws.close(resolved.code, resolved.error);
            return;
        }

        if (env.DO_MOCK) {
            attachMockTerminal(ws, resolved.session);
            return;
        }

        attachSshTerminal(ws, env, resolved.session);
    });

    return () => wss.close();
}

export { startTerminalGateway };
