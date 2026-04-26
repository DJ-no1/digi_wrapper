import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { createServer } from "node:http";

import env from "./config.js";
import { initDb } from "./db.js";
import { DoClient } from "./doClient.js";
import { makeVpsService } from "./vpsService.js";
import { readSshPrivateKeyMeta } from "./readSshPrivateKey.js";
import { startTtlScheduler } from "./scheduler.js";
import { startTerminalGateway } from "./terminalGateway.js";
import ApiError from "./common/utils/api-error.js";
import authRoutes from "./modules/auth/auth.routes.js";
import { authenticate } from "./modules/auth/auth.middleware.js";

let vpsService;

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use(
    cors({
        origin: env.FRONTEND_ORIGIN,
        credentials: true
    })
);

app.use("/api/auth", authRoutes);

app.get("/health", (_req, res) => {
    res.json({ ok: true, mock: env.DO_MOCK, ttlMinutes: env.VPS_TTL_MINUTES });
});

app.get("/api/vps/sessions", authenticate, async (req, res) => {
    try {
        const sessions = await vpsService.listUserSessions(req.user.id);
        return res.json({ sessions });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

app.post("/api/vps", authenticate, async (req, res) => {
    try {
        const session = await vpsService.requestVps(req.user.id);
        res.status(201).json({ session });
    } catch (error) {
        const status = error.message.includes("active GPU") ? 409 : 500;
        res.status(status).json({ error: error.message });
    }
});

app.get("/api/vps/active", authenticate, async (req, res) => {
    const session = await vpsService.getActiveSession(req.user.id);
    if (!session) {
        return res.status(404).json({ error: "No active GPU instance found" });
    }
    return res.json({ session });
});

app.get("/api/vps/:id", authenticate, async (req, res) => {
    const session = await vpsService.getSession(Number(req.params.id));
    if (!session) {
        return res.status(404).json({ error: "Session not found" });
    }
    if (session.user_id !== req.user.id) {
        return res.status(403).json({ error: "Forbidden" });
    }
    return res.json({ session });
});

app.delete("/api/vps/:id", authenticate, async (req, res) => {
    const existing = await vpsService.getSession(Number(req.params.id));
    if (!existing) {
        return res.status(404).json({ error: "Session not found" });
    }
    if (existing.user_id !== req.user.id) {
        return res.status(403).json({ error: "Forbidden" });
    }

    try {
        const result = await vpsService.destroyVps({
            sessionId: Number(req.params.id),
            initiatedBy: "user"
        });
        return res.json({ success: true, id: result.id, deleted: result.deleted });
    } catch (error) {
        return res.status(500).json({ error: error.message });
    }
});

app.all("/{*path}", (req, _res, next) => {
    next(ApiError.notFound(`Route ${req.originalUrl} not found`));
});

app.use((error, _req, res, _next) => {
    const statusCode = error?.statusCode || 500;
    const message = error?.message || "Internal server error";
    res.status(statusCode).json({ error: message });
});

function logInBrowserTerminalSshKeyStatus() {
    if (env.DO_MOCK) {
        console.log("[DigiWrapper] DO_MOCK=true: in-browser terminal uses the mock shell (no SSH to droplets).");
        return;
    }
    const meta = readSshPrivateKeyMeta(env);
    if (meta.key) {
        const where =
            meta.source === "default_file" && meta.filePath
                ? `default file ${meta.filePath}`
                : meta.source === "path" && meta.filePath
                  ? `DO_SSH_PRIVATE_KEY_PATH=${meta.filePath}`
                  : "DO_SSH_PRIVATE_KEY";
        console.log(`[DigiWrapper] In-browser terminal will SSH using: ${where}`);
        return;
    }
    console.warn(
        "[DigiWrapper] No SSH private key found (env, DO_SSH_PRIVATE_KEY_PATH, or ~/.ssh/id_ed25519|id_rsa|id_ecdsa). " +
            "The in-browser shell will not connect until a key matching DO_SSH_KEYS is available on this host."
    );
}

async function startServer() {
    await initDb();

    logInBrowserTerminalSshKeyStatus();

    const doClient = new DoClient({ token: env.DO_API_TOKEN, mock: env.DO_MOCK });
    vpsService = makeVpsService({ env, doClient });
    startTtlScheduler(vpsService);
    const server = createServer(app);
    startTerminalGateway({ server, env, doClient });

    server.listen(env.PORT, () => {
        console.log(`Backend listening on http://localhost:${env.PORT}`);
    });
}

startServer().catch((error) => {
    console.error("Failed to start backend", error);
    process.exit(1);
});
