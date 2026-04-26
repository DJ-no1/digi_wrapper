"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  is_verified?: boolean;
}

interface DashboardCardProps {
  user: AuthUser;
  onLogout: () => Promise<void>;
  isLoading: boolean;
}

export function DashboardCard({ user, onLogout, isLoading }: DashboardCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Your account</CardTitle>
        <CardDescription>
          You can run <strong>one</strong> active droplet at a time, for up to one
          hour. When it is ready, use <strong>Terminal</strong> in the header to
          open a shell and start your workload (inference, training, etc.).
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-1 text-sm text-muted-foreground">
        <p>
          <span className="text-foreground">{user.name}</span>
        </p>
        <p className="break-all">{user.email}</p>
      </CardContent>
      <Separator />
      <CardFooter>
        <Button
          type="button"
          variant="outline"
          onClick={onLogout}
          disabled={isLoading}
          className="w-full sm:w-auto"
        >
          {isLoading ? "Signing out…" : "Log out"}
        </Button>
      </CardFooter>
    </Card>
  );
}
