"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  AlertCircle,
  Loader2,
  ServerOff,
  Terminal,
  Trash2,
} from "lucide-react";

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

interface SessionsListProps {
  onSessionSelect?: (session: Session) => void;
  /** Called after a session is fully removed (API + DB). */
  onSessionDeleted?: (sessionId: number) => void;
  apiBaseUrl?: string;
}

const ACCESS_TOKEN_KEY = "dw_access_token";
const FALLBACK_API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000";

export function SessionsList({
  onSessionSelect,
  onSessionDeleted,
  apiBaseUrl = FALLBACK_API_BASE_URL,
}: SessionsListProps) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [destroyTarget, setDestroyTarget] = useState<Session | null>(null);

  const fetchSessions = useCallback(
    async (silent = false) => {
      const token = window.localStorage.getItem(ACCESS_TOKEN_KEY);
      if (!token) {
        setSessions([]);
        if (!silent) {
          setLoading(false);
          setError("Sign in on the home page to list your sessions.");
        }
        return;
      }

      try {
        if (!silent) {
          setLoading(true);
        }
        setError(null);
        const response = await fetch(`${apiBaseUrl}/api/vps/sessions`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          credentials: "include",
        });

        if (!response.ok) {
          throw new Error("Failed to fetch sessions");
        }

        const data = (await response.json()) as { sessions: Session[] };
        setSessions(data.sessions);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unknown error");
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [apiBaseUrl],
  );

  useEffect(() => {
    const kickoffTimer = window.setTimeout(() => {
      void fetchSessions(false);
    }, 0);
    const interval = window.setInterval(() => {
      void fetchSessions(true);
    }, 5000);
    return () => {
      window.clearTimeout(kickoffTimer);
      window.clearInterval(interval);
    };
  }, [fetchSessions]);

  const runDestroy = async (session: Session): Promise<boolean> => {
    try {
      setDeleting(session.id);
      setError(null);
      const token = window.localStorage.getItem(ACCESS_TOKEN_KEY);
      if (!token) {
        throw new Error("Sign in again before deleting a session");
      }

      const response = await fetch(`${apiBaseUrl}/api/vps/${session.id}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        credentials: "include",
      });

      const data = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to delete session");
      }

      if (!data.success) {
        throw new Error("Failed to delete session");
      }

      setSessions((previous) => previous.filter((s) => s.id !== session.id));
      onSessionDeleted?.(session.id);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
      return false;
    } finally {
      setDeleting(null);
    }
  };

  const getStatusVariant = (
    status: Session["status"],
  ): "default" | "secondary" | "destructive" | "outline" => {
    switch (status) {
      case "ready":
        return "default";
      case "provisioning":
      case "requested":
        return "secondary";
      case "expiring":
      case "destroyed":
        return "outline";
      case "failed":
        return "destructive";
      default:
        return "default";
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString();
  };

  const getTimeRemaining = (expiresAt: string) => {
    const expires = new Date(expiresAt).getTime();
    const now = new Date().getTime();
    const remaining = expires - now;

    if (remaining <= 0) return "Expired";

    const hours = Math.floor(remaining / (1000 * 60 * 60));
    const minutes = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));

    return `${hours}h ${minutes}m left`;
  };

  if (loading) {
    return (
      <div className="flex min-h-40 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30">
        <div className="flex flex-col items-center gap-2 text-center">
          <Loader2 className="size-8 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Loading sessions…</p>
        </div>
      </div>
    );
  }

  if (error && sessions.length === 0) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="text-current" />
        <AlertTitle>Sessions unavailable</AlertTitle>
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }

  if (sessions.length === 0) {
    return (
      <Card className="border-dashed bg-muted/20">
        <div className="flex flex-col gap-1 p-8 text-center">
          <p className="text-sm font-medium text-foreground">No sessions yet</p>
          <p className="text-sm text-muted-foreground">
            Create a droplet with the button above, or from home, then open
            Terminal when the machine is ready.
          </p>
        </div>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <Alert variant="destructive">
          <AlertCircle className="text-current" />
          <AlertTitle>Update failed</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {sessions.map((session) => (
        <Card
          key={session.id}
          className="overflow-hidden border-border transition-colors hover:border-primary/20"
        >
          <CardHeader className="pb-2">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1.5">
                <CardTitle className="text-lg font-semibold">
                  Session #{session.id}
                </CardTitle>
                <CardDescription className="text-sm text-muted-foreground">
                  {session.region} · {session.size}
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(session.status === "requested" ||
                  session.status === "provisioning") && (
                  <Loader2
                    className="size-3.5 shrink-0 animate-spin text-muted-foreground"
                    aria-hidden
                  />
                )}
                {session.status === "failed" && (
                  <AlertCircle
                    className="size-3.5 shrink-0 text-destructive"
                    aria-hidden
                  />
                )}
                <Badge
                  variant={getStatusVariant(session.status)}
                  className="capitalize"
                >
                  {session.status}
                </Badge>
              </div>
            </div>
            {session.error_message && (
              <p className="pt-1 text-sm text-destructive">
                {session.error_message}
              </p>
            )}
          </CardHeader>
          <CardContent className="pt-0">
            <div className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
              <div className="rounded-lg border border-border/80 bg-muted/30 px-2.5 py-2">
                <p className="text-xs font-medium text-muted-foreground">
                  Droplet id
                </p>
                <p className="truncate font-mono text-xs text-foreground">
                  {session.droplet_id || "—"}
                </p>
              </div>
              <div className="rounded-lg border border-border/80 bg-muted/30 px-2.5 py-2">
                <p className="text-xs font-medium text-muted-foreground">IP</p>
                <p className="truncate font-mono text-xs text-foreground">
                  {session.droplet_ip || "—"}
                </p>
              </div>
              <div className="rounded-lg border border-border/80 bg-muted/30 px-2.5 py-2">
                <p className="text-xs font-medium text-muted-foreground">
                  Image
                </p>
                <p className="truncate text-xs text-foreground">
                  {session.image}
                </p>
              </div>
              <div className="rounded-lg border border-border/80 bg-muted/30 px-2.5 py-2">
                <p className="text-xs font-medium text-muted-foreground">
                  Time left
                </p>
                <p className="text-xs font-medium text-foreground">
                  {getTimeRemaining(session.expires_at)}
                </p>
              </div>
              <div className="col-span-2 md:col-span-2">
                <p className="text-xs font-medium text-muted-foreground">
                  Created
                </p>
                <p className="text-xs text-foreground">
                  {formatDate(session.created_at)}
                </p>
              </div>
              <div className="col-span-2 md:col-span-2">
                <p className="text-xs font-medium text-muted-foreground">
                  Expires
                </p>
                <p className="text-xs text-foreground">
                  {formatDate(session.expires_at)}
                </p>
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-2 border-t bg-muted/20 pt-4 sm:flex-row sm:justify-end">
            {session.status === "ready" && (
              <Button
                className="w-full gap-2 sm:mr-auto sm:w-auto"
                onClick={() => onSessionSelect?.(session)}
              >
                <Terminal className="size-4" data-icon="inline-start" />
                Open terminal
              </Button>
            )}
            <div className="flex w-full flex-wrap justify-end gap-2 sm:w-auto">
              <Button
                type="button"
                variant="destructive"
                className="w-full gap-2 sm:w-auto"
                disabled={deleting === session.id}
                onClick={() => setDestroyTarget(session)}
              >
                {deleting === session.id ? (
                  <Loader2 className="animate-spin" data-icon="inline-start" />
                ) : (
                  <Trash2 data-icon="inline-start" />
                )}
                Destroy
              </Button>
            </div>
          </CardFooter>
        </Card>
      ))}

      <AlertDialog
        open={destroyTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDestroyTarget(null);
          }
        }}
      >
        <AlertDialogContent size="default" className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>
              Destroy this droplet permanently?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-left sm:text-left">
              <span className="text-foreground/90">
                The cloud instance is removed, and this session (including
                history stored in our app) is deleted from the database. You can
                create a new droplet after this.
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel type="button" disabled={deleting !== null}>
              Cancel
            </AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              className="gap-2"
              disabled={deleting !== null}
              onClick={async () => {
                if (!destroyTarget) return;
                const target = destroyTarget;
                const ok = await runDestroy(target);
                if (ok) {
                  setDestroyTarget(null);
                }
              }}
            >
              {deleting !== null ? (
                "Destroying…"
              ) : (
                <>
                  <ServerOff className="size-4" aria-hidden />
                  Destroy
                </>
              )}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
