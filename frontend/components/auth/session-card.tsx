"use client";

import { useMemo, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ServerOff } from "lucide-react";

interface Session {
  id: number;
  user_id: string;
  status: string;
  droplet_id: string | null;
  droplet_ip: string | null;
  region: string;
  size: string;
  image: string;
  created_at: string;
  expires_at: string;
  destroyed_at: string | null;
  error_message: string | null;
}

interface SessionCardProps {
  session: Session | null;
  onRequestVps: () => Promise<void>;
  onFetchSession: () => Promise<void>;
  onDestroySession: () => Promise<boolean>;
  isLoading: "request" | "fetch" | "destroy" | null;
  clockNow: number;
}

const ACTIVE_STATUSES = ["requested", "provisioning", "ready", "expiring"];

function formatRemaining(ms: number) {
  if (ms <= 0) return "Expired";

  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return `${hours.toString().padStart(2, "0")}:${minutes
    .toString()
    .padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
}

function formatIso(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString();
}

function statusLabel(status: string) {
  if (status === "ready") return "Ready for terminal";
  if (status === "provisioning" || status === "requested")
    return "Provisioning…";
  if (status === "expiring") return "Expiring soon";
  if (status === "failed") return "Failed";
  if (status === "destroyed") return "Released";
  return status;
}

export function SessionCard({
  session,
  onRequestVps,
  onFetchSession,
  onDestroySession,
  isLoading,
  clockNow,
}: SessionCardProps) {
  const [releaseOpen, setReleaseOpen] = useState(false);
  const isSessionActive = session
    ? ACTIVE_STATUSES.includes(session.status)
    : false;

  const remainingMs = useMemo(() => {
    if (!session) return null;
    return new Date(session.expires_at).getTime() - clockNow;
  }, [session, clockNow]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Your droplet</CardTitle>
        <CardDescription>
          One hour from provision. A single instance per account. Open{" "}
          <strong>Terminal</strong> when status is ready, then run inference,
          training, or use SSH with the public IP below.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Button
            type="button"
            onClick={onRequestVps}
            disabled={isLoading !== null}
            className="w-full"
          >
            {isLoading === "request" ? "Requesting…" : "Get a droplet (1h)"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={onFetchSession}
            disabled={isLoading !== null}
            className="w-full"
          >
            {isLoading === "fetch" ? "Refreshing…" : "Refresh status"}
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => setReleaseOpen(true)}
            disabled={isLoading !== null || !session || !isSessionActive}
            className="w-full"
          >
            {isLoading === "destroy" ? "Releasing…" : "Release droplet"}
          </Button>
        </div>

        <AlertDialog open={releaseOpen} onOpenChange={setReleaseOpen}>
          <AlertDialogContent size="default" className="sm:max-w-md">
            <AlertDialogHeader>
              <AlertDialogTitle>Release and delete this session?</AlertDialogTitle>
              <AlertDialogDescription className="text-left sm:text-left">
                The virtual machine in the cloud is destroyed, session history and
                audit data for it are removed from our system, and you can request a
                new droplet. This cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel type="button">Cancel</AlertDialogCancel>
              <Button
                type="button"
                variant="destructive"
                className="gap-2"
                disabled={isLoading === "destroy"}
                onClick={async () => {
                  const ok = await onDestroySession();
                  if (ok) {
                    setReleaseOpen(false);
                  }
                }}
              >
                {isLoading === "destroy" ? (
                  "Releasing…"
                ) : (
                  <>
                    <ServerOff className="size-4" aria-hidden />
                    Release
                  </>
                )}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {session ? (
          <>
            <Separator />

            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={session.status === "failed" ? "destructive" : "default"}
                className="font-normal"
              >
                {statusLabel(session.status)}
              </Badge>
              <Badge variant="outline" className="font-normal">
                {session.region}
              </Badge>
            </div>

            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="rounded-lg border bg-muted/50 p-3">
                <dt className="text-xs font-medium text-muted-foreground">
                  Public IP
                </dt>
                <dd className="mt-0.5 font-mono text-sm text-foreground">
                  {session.droplet_ip ?? "Not assigned yet"}
                </dd>
              </div>
              <div className="rounded-lg border bg-muted/50 p-3">
                <dt className="text-xs font-medium text-muted-foreground">
                  Time left
                </dt>
                <dd className="mt-0.5 font-mono text-base font-semibold text-primary">
                  {remainingMs === null ? "—" : formatRemaining(remainingMs)}
                </dd>
              </div>
              <div className="rounded-lg border bg-muted/50 p-3">
                <dt className="text-xs font-medium text-muted-foreground">Size</dt>
                <dd className="text-sm text-foreground">{session.size}</dd>
              </div>
              <div className="rounded-lg border bg-muted/50 p-3">
                <dt className="text-xs font-medium text-muted-foreground">Image</dt>
                <dd className="text-sm text-foreground">{session.image}</dd>
              </div>
              <div className="rounded-lg border bg-muted/50 p-3 sm:col-span-2">
                <dt className="text-xs font-medium text-muted-foreground">Ends at</dt>
                <dd className="text-sm text-foreground">
                  {formatIso(session.expires_at)}
                </dd>
              </div>
            </div>

            {session.error_message && (
              <Alert variant="destructive">
                <AlertTitle>Couldn&apos;t complete provisioning</AlertTitle>
                <AlertDescription>{session.error_message}</AlertDescription>
              </Alert>
            )}
          </>
        ) : (
          <Alert>
            <AlertTitle>No droplet yet</AlertTitle>
            <AlertDescription>
              Request a droplet, wait until it is ready, then go to{" "}
              <strong>Terminal</strong> to get a live shell. You can also SSH to
              the public IP from your own machine when it appears.
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}
