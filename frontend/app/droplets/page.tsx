"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SessionsList } from "@/components/terminal/sessions-list";
import { TerminalComponent } from "@/components/terminal/terminal";
import { AlertCircle, Loader2, Plus, X } from "lucide-react";

interface Session {
  id: number;
  status:
    | "requested"
    | "provisioning"
    | "ready"
    | "expiring"
    | "destroyed"
    | "failed";
  droplet_id: string | null;
  droplet_ip: string | null;
  region: string;
  size: string;
  image: string;
  created_at: string;
  expires_at: string;
  error_message: string | null;
}

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000";
const ACCESS_TOKEN_KEY = "dw_access_token";

export default function DropletsPage() {
  const [selectedSession, setSelectedSession] = useState<Session | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const createNewDroplet = async () => {
    try {
      setCreating(true);
      setError(null);
      const token = window.localStorage.getItem(ACCESS_TOKEN_KEY);
      if (!token) {
        throw new Error(
          "Please sign in on the dashboard before creating a droplet.",
        );
      }

      const response = await fetch(`${API_BASE_URL}/api/vps`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        credentials: "include",
      });

      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        throw new Error(data.error || "Failed to create droplet");
      }

      setRefreshKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="min-h-0 flex-1 bg-background text-foreground">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Droplet terminal
            </h1>
            <p className="text-sm text-muted-foreground sm:text-base">
              When your droplet is ready, use the in-browser shell here. You can
              return to{" "}
              <Link
                href="/"
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                home
              </Link>{" "}
              to check status and time left.
            </p>
          </div>
          <Button
            size="lg"
            className="shrink-0 gap-2"
            disabled={creating}
            onClick={createNewDroplet}
          >
            {creating ? (
              <Loader2 className="animate-spin" data-icon="inline-start" />
            ) : (
              <Plus data-icon="inline-start" />
            )}
            New droplet
          </Button>
        </div>

        <Card className="border-border" id="local-ssh">
          <CardHeader>
            <CardTitle className="text-base">
              Connect from your own computer (no server code)
            </CardTitle>
            <CardDescription>
              You only need the droplet <strong>public IP</strong> from this
              app. The <strong>droplet id</strong> (shown with a session below)
              is just a reference if you contact support — you do{" "}
              <strong>not</strong> need a cloud provider account. Use your
              system terminal to SSH in and run inference, training, or scripts
              on the machine.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 text-sm text-foreground">
            <ol className="list-decimal space-y-2 pl-5">
              <li>
                <strong>Install OpenSSH</strong> (macOS and most Linux: already
                there; Windows: optional &quot;OpenSSH Client&quot; in
                apps/features, or use WSL, or Git Bash).
              </li>
              <li>
                When the droplet has a <strong>public IP</strong>, run:
                <pre className="mt-2 overflow-x-auto rounded-lg border border-border bg-muted/50 p-3 font-mono text-xs text-foreground sm:text-sm">
                  ssh root@&lt;public-ip&gt;
                </pre>
                The first time, confirm the host key fingerprint (type{" "}
                <code className="rounded bg-muted px-1 font-mono text-xs">
                  yes
                </code>
                ).
              </li>
              <li>
                If your key is <strong>not</strong> the default (
                <code className="rounded bg-muted px-1 text-xs">
                  ~/.ssh/id_ed25519
                </code>{" "}
                or <code className="rounded bg-muted px-1 text-xs">id_rsa</code>
                ), specify the private key:
                <pre className="mt-2 overflow-x-auto rounded-lg border border-border bg-muted/50 p-3 font-mono text-xs text-foreground sm:text-sm">
                  ssh -i /path/to/your_private_key root@&lt;public-ip&gt;
                </pre>
                On Windows, use a path your shell understands (WSL: Linux paths;
                PowerShell: backslashes or quotes if needed).
              </li>
              <li>
                <strong>Authentication:</strong> each droplet is set up with a
                specific SSH key (chosen when the product is run). You must use
                the <strong>private key</strong> that matches a{" "}
                <strong>public</strong> key on that server — usually a key Digi
                Wrapper was configured to use, or a key the operator gave you.
                If you see
                <code className="mx-1 rounded bg-muted px-1 text-xs">
                  Permission denied (publickey)
                </code>
                , you are not using the right private key, or you need the
                operator to add your public key to new droplets. You do{" "}
                <strong>not</strong> get access through the cloud provider;
                contact support for help.
              </li>
              <li>
                <strong>Run work on the droplet</strong> after you have a shell:
                install dependencies (e.g.{" "}
                <code className="rounded bg-muted px-1 text-xs">apt</code>,{" "}
                <code className="rounded bg-muted px-1 text-xs">pip</code>,
                containers), copy files with{" "}
                <code className="rounded bg-muted px-1 text-xs">scp</code> or{" "}
                <code className="rounded bg-muted px-1 text-xs">rsync</code>,
                then start your training or inference command. The droplet has
                no direct connection to the web app’s backend code; it is just a
                remote Linux host at that IP.
              </li>
            </ol>
          </CardContent>
        </Card>

        <Card className="border-border/80 bg-muted/20">
          <CardHeader>
            <CardTitle className="text-base">
              In-browser terminal: SSH on the API server
            </CardTitle>
            <CardDescription>
              If the terminal shows &quot;Terminal is not configured. Set
              DO_SSH_PRIVATE_KEY or DO_SSH_PRIVATE_KEY_PATH&quot;, the machine
              running the Digi Wrapper API does not have a droplet private key
              loaded. The browser connects to your API, and the API opens SSH to
              the droplet.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 text-sm text-foreground">
            <ol className="list-decimal space-y-2 pl-5">
              <li>
                In DigitalOcean, use an SSH key whose <strong>public</strong>{" "}
                half is on the account, and set{" "}
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
                  DO_SSH_KEYS
                </code>{" "}
                (comma‑separated key IDs or fingerprints) in the API{" "}
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
                  .env
                </code>{" "}
                so new droplets receive that public key.
              </li>
              <li>
                On the <strong>same</strong> host that runs the API, configure
                the matching <strong>private</strong> key so the process can SSH
                as{" "}
                <code className="rounded bg-muted px-1 font-mono text-xs">
                  root
                </code>{" "}
                (or your{" "}
                <code className="rounded bg-muted px-1 font-mono text-xs">
                  DO_SSH_USER
                </code>
                ). Use <strong>one</strong> of:
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-muted-foreground">
                  <li>
                    <code className="text-foreground">DO_SSH_PRIVATE_KEY</code>{" "}
                    — full PEM as a string (newlines in a single line can be
                    written as <code className="text-foreground">\n</code>).
                  </li>
                  <li>
                    <code className="text-foreground">
                      DO_SSH_PRIVATE_KEY_PATH
                    </code>{" "}
                    — absolute path to the key file the API can read (for
                    example your OpenSSH private key under{" "}
                    <code className="text-foreground">.ssh</code>).
                  </li>
                  <li>
                    If neither is set, the API will try, in order,{" "}
                    <code className="text-foreground">~/.ssh/id_ed25519</code>,{" "}
                    <code className="text-foreground">id_rsa</code>, and{" "}
                    <code className="text-foreground">id_ecdsa</code> (same key
                    pair you use in{" "}
                    <code className="text-foreground">DO_SSH_KEYS</code>) —
                    often no extra env is needed.
                  </li>
                </ul>
              </li>
              <li>
                If the key is encrypted, set{" "}
                <code className="rounded bg-muted px-1 font-mono text-xs">
                  DO_SSH_KEY_PASSPHRASE
                </code>
                . Port defaults are in{" "}
                <code className="rounded bg-muted px-1 font-mono text-xs">
                  backend/.env.example
                </code>{" "}
                next to other{" "}
                <code className="rounded bg-muted px-1 font-mono text-xs">
                  DO_SSH_*
                </code>{" "}
                variables.
              </li>
              <li>Restart the API after changing environment variables.</li>
            </ol>
            <p className="text-muted-foreground">
              <strong>Quick SSH</strong> on this page (
              <code className="rounded bg-muted px-1 font-mono text-xs">
                ssh root@&lt;ip&gt;
              </code>
              ) uses OpenSSH on <em>your</em> computer and does not use these
              server variables; only the embedded terminal does.
            </p>
          </CardContent>
        </Card>

        {error && (
          <Alert variant="destructive">
            <AlertCircle className="text-current" />
            <AlertTitle>Request failed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
            <AlertAction>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                onClick={() => setError(null)}
                aria-label="Dismiss"
              >
                <X />
              </Button>
            </AlertAction>
          </Alert>
        )}

        {selectedSession ? (
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold">Shell on your droplet</h2>
                <p className="text-sm text-muted-foreground">
                  {selectedSession.region} ·{" "}
                  {selectedSession.droplet_ip ?? "IP not ready yet"}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => setSelectedSession(null)}
              >
                Back to sessions
              </Button>
            </div>

            <div className="h-[min(70vh,640px)] min-h-[320px] w-full overflow-hidden rounded-xl border border-border bg-card shadow-sm">
              <TerminalComponent
                sessionId={selectedSession.id}
                dropletIp={selectedSession.droplet_ip}
                apiBaseUrl={API_BASE_URL}
              />
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Quick SSH from this session
                </CardTitle>
                <CardDescription>
                  Copy the command below, then use{" "}
                  <a
                    href="#local-ssh"
                    className="font-medium text-primary underline-offset-4 hover:underline"
                  >
                    Connect from your own computer
                  </a>{" "}
                  for install tips, the{" "}
                  <code className="font-mono text-xs">-i</code> key option, and
                  what to do if access is denied.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <p className="text-xs text-muted-foreground">
                  Reference id (e.g. for support, if the operator asks for it):{" "}
                  <code className="font-mono text-foreground">
                    {selectedSession.droplet_id ?? "— (not available yet)"}
                  </code>
                </p>
                <pre className="overflow-x-auto rounded-lg border border-border bg-muted/50 p-3 font-mono text-sm text-foreground">
                  ssh root@{selectedSession.droplet_ip ?? "<droplet-ip>"}
                </pre>
              </CardContent>
            </Card>
          </div>
        ) : (
          <div key={refreshKey} className="flex flex-col gap-4">
            <h2 className="text-lg font-semibold">Your droplets</h2>
            <SessionsList
              onSessionSelect={setSelectedSession}
              onSessionDeleted={(id) => {
                setSelectedSession((current) =>
                  current?.id === id ? null : current,
                );
              }}
              apiBaseUrl={API_BASE_URL}
            />
          </div>
        )}
      </div>
    </div>
  );
}
