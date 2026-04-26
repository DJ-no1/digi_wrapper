"use client";

import { useEffect, useRef, useState } from "react";
import type { Terminal as XTerm } from "xterm";
import type { FitAddon as XTermFitAddon } from "xterm-addon-fit";
import "xterm/css/xterm.css";

interface TerminalProps {
  sessionId: number;
  dropletIp: string | null;
  apiBaseUrl?: string;
}

type ConnectionState = "connecting" | "connected" | "disconnected" | "error";
type GatewayMessage =
  | { type: "ready" }
  | { type: "output"; data: string }
  | { type: "error" | "info"; message: string };

const ACCESS_TOKEN_KEY = "dw_access_token";
const FALLBACK_API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000";

function parseMessage(raw: string): GatewayMessage | null {
  try {
    const parsed = JSON.parse(raw) as Partial<GatewayMessage>;
    if (parsed.type === "ready") {
      return { type: "ready" };
    }

    if (parsed.type === "output" && typeof parsed.data === "string") {
      return { type: "output", data: parsed.data };
    }

    if (
      (parsed.type === "error" || parsed.type === "info") &&
      typeof parsed.message === "string"
    ) {
      return { type: parsed.type, message: parsed.message };
    }
  } catch {
    return null;
  }

  return null;
}

function buildTerminalWsUrl(apiBaseUrl: string, sessionId: number, token: string) {
  const httpUrl = new URL(apiBaseUrl);
  const wsProtocol = httpUrl.protocol === "https:" ? "wss:" : "ws:";
  const wsUrl = new URL("/ws/terminal", `${wsProtocol}//${httpUrl.host}`);
  wsUrl.searchParams.set("sessionId", String(sessionId));
  wsUrl.searchParams.set("token", token);
  return wsUrl.toString();
}

export function TerminalComponent({
  sessionId,
  dropletIp,
  apiBaseUrl = FALLBACK_API_BASE_URL,
}: TerminalProps) {
  const terminalContainerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<XTerm | null>(null);
  const fitAddonRef = useRef<XTermFitAddon | null>(null);
  const socketRef = useRef<WebSocket | null>(null);

  const [isLoaded, setIsLoaded] = useState(false);
  const [connectionState, setConnectionState] = useState<ConnectionState>("connecting");

  useEffect(() => {
    let handleResize: (() => void) | null = null;

    const initTerminal = async () => {
      try {
        const terminalToken = window.localStorage.getItem(ACCESS_TOKEN_KEY);
        if (!terminalToken) {
          setConnectionState("error");
          return;
        }

        const [{ Terminal }, { FitAddon }] = await Promise.all([
          import("xterm"),
          import("xterm-addon-fit"),
        ]);

        if (!terminalContainerRef.current) {
          setConnectionState("error");
          return;
        }

        const terminal = new Terminal({
          cols: 120,
          rows: 40,
          theme: {
            background: "#0a0a0a",
            foreground: "#d0d0d0",
            cursor: "#00ff00",
          },
          fontSize: 14,
          fontFamily: '"Courier New", monospace',
          cursorBlink: true,
          convertEol: false,
        });

        const fitAddon = new FitAddon();
        terminalRef.current = terminal;
        fitAddonRef.current = fitAddon;

        terminal.loadAddon(fitAddon);
        terminal.open(terminalContainerRef.current);
        fitAddon.fit();
        setIsLoaded(true);

        terminal.writeln("\x1b[1;32m=== DigiWrapper Terminal ===\x1b[0m");
        terminal.writeln(`\x1b[1;36mSession ID:\x1b[0m ${sessionId}`);
        terminal.writeln(`\x1b[1;36mDroplet IP:\x1b[0m ${dropletIp ?? "resolving..."}`);
        terminal.writeln(`\x1b[1;33mSSH:\x1b[0m ssh root@${dropletIp ?? "<droplet-ip>"}`);
        terminal.writeln("\x1b[33mConnecting to backend terminal gateway...\x1b[0m");
        terminal.writeln("");

        const ws = new WebSocket(buildTerminalWsUrl(apiBaseUrl, sessionId, terminalToken));
        socketRef.current = ws;

        const sendResize = () => {
          const activeSocket = socketRef.current;
          const activeTerminal = terminalRef.current;
          if (!activeSocket || !activeTerminal || activeSocket.readyState !== WebSocket.OPEN) {
            return;
          }

          activeSocket.send(
            JSON.stringify({
              type: "resize",
              cols: activeTerminal.cols,
              rows: activeTerminal.rows,
            })
          );
        };

        ws.onopen = () => {
          setConnectionState("connected");
          terminal.writeln("\x1b[32mConnected.\x1b[0m");
          sendResize();
        };

        ws.onmessage = (event) => {
          const parsed = parseMessage(String(event.data));
          if (!parsed) {
            return;
          }

          if (parsed.type === "output") {
            terminal.write(parsed.data);
            return;
          }

          if (parsed.type === "ready") {
            terminal.writeln("\x1b[32mRemote shell ready.\x1b[0m");
            return;
          }

          if (parsed.type === "info") {
            terminal.writeln(`\r\n\x1b[36m${parsed.message}\x1b[0m`);
            return;
          }

          if (parsed.type === "error") {
            setConnectionState("error");
            terminal.writeln(`\r\n\x1b[31m${parsed.message}\x1b[0m`);
          }
        };

        ws.onerror = () => {
          setConnectionState("error");
          terminal.writeln("\r\n\x1b[31mTerminal socket error.\x1b[0m");
        };

        ws.onclose = () => {
          setConnectionState((current) => (current === "error" ? current : "disconnected"));
          terminal.writeln("\r\n\x1b[33mTerminal disconnected.\x1b[0m");
        };

        terminal.onData((data: string) => {
          if (ws.readyState !== WebSocket.OPEN) {
            return;
          }

          ws.send(JSON.stringify({ type: "input", data }));
        });

        handleResize = () => {
          const activeTerminal = terminalRef.current;
          const activeFitAddon = fitAddonRef.current;
          if (!activeTerminal || !activeFitAddon) {
            return;
          }

          activeFitAddon.fit();
          sendResize();
        };
        window.addEventListener("resize", handleResize);
      } catch {
        setConnectionState("error");
      }
    };

    void initTerminal();

    return () => {
      if (handleResize) {
        window.removeEventListener("resize", handleResize);
      }

      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }

      if (terminalRef.current) {
        terminalRef.current.dispose();
        terminalRef.current = null;
      }

      fitAddonRef.current = null;
    };
  }, [apiBaseUrl, dropletIp, sessionId]);

  const stateColorClass =
    connectionState === "connected"
      ? "text-green-400"
      : connectionState === "connecting"
      ? "text-yellow-400"
      : connectionState === "error"
      ? "text-red-400"
      : "text-gray-400";

  return (
    <div className="flex flex-col h-full bg-black rounded-lg border border-gray-700 overflow-hidden">
      <div className="px-3 py-2 border-b border-gray-800 text-xs">
        <span className={stateColorClass}>Terminal {connectionState}</span>
      </div>
      <div className="relative flex-1 overflow-hidden">
        <div ref={terminalContainerRef} className="w-full h-full" />
        {!isLoaded && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/90">
            <div className="text-gray-400">
              {connectionState === "error"
                ? "Unable to initialize terminal. Please login again."
                : "Loading terminal..."}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
