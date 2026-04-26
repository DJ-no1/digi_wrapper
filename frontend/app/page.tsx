"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LoginCard } from "@/components/auth/login-card";
import { RegisterCard } from "@/components/auth/register-card";
import { VerificationCard } from "@/components/auth/verification-card";
import { DashboardCard } from "@/components/auth/dashboard-card";
import { SessionCard } from "@/components/auth/session-card";

type SessionStatus =
  | "requested"
  | "provisioning"
  | "ready"
  | "expiring"
  | "destroyed"
  | "failed";

type Session = {
  id: number;
  user_id: string;
  status: SessionStatus;
  droplet_id: string | null;
  droplet_ip: string | null;
  region: string;
  size: string;
  image: string;
  created_at: string;
  expires_at: string;
  destroyed_at: string | null;
  error_message: string | null;
};

type SessionResponse = {
  session: Session;
};

type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  is_verified?: boolean;
};

type ApiEnvelope<T> = {
  success?: boolean;
  message?: string;
  data?: T;
  error?: string;
};

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000";
const ACCESS_TOKEN_KEY = "dw_access_token";
const ACTIVE_STATUSES: SessionStatus[] = [
  "requested",
  "provisioning",
  "ready",
  "expiring",
];

function isActiveStatus(status: SessionStatus) {
  return ACTIVE_STATUSES.includes(status);
}

export default function Home() {
  const [authMode, setAuthMode] = useState<"login" | "register" | "verify">(
    "login",
  );
  const [accessToken, setAccessToken] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(ACCESS_TOKEN_KEY);
  });
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loadingAuth, setLoadingAuth] = useState<
    "login" | "register" | "verify" | "logout" | null
  >(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loadingAction, setLoadingAction] = useState<
    "request" | "fetch" | "destroy" | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [clockNow, setClockNow] = useState(() => Date.now());

  useEffect(() => {
    const ticker = window.setInterval(() => setClockNow(Date.now()), 1000);
    return () => window.clearInterval(ticker);
  }, []);

  const saveAccessToken = useCallback((token: string | null) => {
    setAccessToken(token);
    if (!token) {
      window.localStorage.removeItem(ACCESS_TOKEN_KEY);
      return;
    }
    window.localStorage.setItem(ACCESS_TOKEN_KEY, token);
  }, []);

  const apiFetch = useCallback(
    async (
      path: string,
      options?: RequestInit,
      withAuth = false,
      retryOnAuthFailure = true,
    ) => {
      const runRequest = async (token: string | null, retry: boolean) => {
        const headers = new Headers(options?.headers || {});
        if (!headers.has("content-type") && options?.body) {
          headers.set("content-type", "application/json");
        }

        if (withAuth && token) {
          headers.set("authorization", `Bearer ${token}`);
        }

        const response = await fetch(`${API_BASE_URL}${path}`, {
          ...options,
          headers,
          credentials: "include",
        });

        if (response.status !== 401 || !withAuth || !retry) {
          return response;
        }

        const refreshResponse = await fetch(
          `${API_BASE_URL}/api/auth/refresh-token`,
          {
            method: "POST",
            credentials: "include",
          },
        );

        if (!refreshResponse.ok) {
          saveAccessToken(null);
          setUser(null);
          return response;
        }

        const refreshPayload = (await refreshResponse.json()) as ApiEnvelope<{
          accessToken: string;
        }>;
        const nextToken = refreshPayload.data?.accessToken;
        if (!nextToken) {
          saveAccessToken(null);
          setUser(null);
          return response;
        }

        saveAccessToken(nextToken);
        return runRequest(nextToken, false);
      };

      return runRequest(accessToken, retryOnAuthFailure);
    },
    [accessToken, saveAccessToken],
  );

  const fetchMyProfile = useCallback(async () => {
    if (!accessToken) {
      setUser(null);
      return;
    }

    const response = await apiFetch("/api/auth/me", undefined, true);
    const payload = (await response.json()) as ApiEnvelope<AuthUser>;

    if (!response.ok || !payload.data) {
      saveAccessToken(null);
      setUser(null);
      return;
    }

    setUser(payload.data);
  }, [accessToken, apiFetch, saveAccessToken]);

  const fetchActiveSession = useCallback(async () => {
    if (!accessToken) {
      setSession(null);
      return;
    }

    const response = await apiFetch("/api/vps/active", undefined, true);
    if (response.status === 404) {
      setSession(null);
      return;
    }

    const payload = (await response.json()) as SessionResponse & {
      error?: string;
    };
    if (!response.ok) {
      setError(payload.error ?? "Unable to load your droplet");
      return;
    }

    setSession(payload.session);
  }, [accessToken, apiFetch]);

  useEffect(() => {
    if (!accessToken) return;
    const timer = window.setTimeout(() => {
      void fetchMyProfile();
      void fetchActiveSession();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [accessToken, fetchMyProfile, fetchActiveSession]);

  const fetchSessionById = useCallback(
    async (id: number, silent = false) => {
      if (!silent) {
        setLoadingAction("fetch");
        setError(null);
        setMessage(null);
      }

      try {
        const response = await apiFetch(`/api/vps/${id}`, undefined, true);

        const payload = (await response.json()) as SessionResponse & {
          error?: string;
        };

        if (!response.ok) {
          throw new Error(payload.error ?? "Unable to fetch droplet");
        }

        setSession(payload.session);
        if (!silent) {
          setMessage("Droplet status updated.");
        }
      } catch (requestError) {
        if (!silent) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Unable to fetch droplet",
          );
        }
      } finally {
        if (!silent) {
          setLoadingAction(null);
        }
      }
    },
    [apiFetch],
  );

  useEffect(() => {
    if (!session || !isActiveStatus(session.status)) {
      return;
    }

    const poller = window.setInterval(() => {
      void fetchSessionById(session.id, true);
    }, 5000);

    return () => window.clearInterval(poller);
  }, [session, fetchSessionById]);

  async function handleRequestVps() {
    setLoadingAction("request");
    setError(null);
    setMessage(null);

    try {
      const response = await apiFetch(
        `/api/vps`,
        {
          method: "POST",
          body: JSON.stringify({}),
        },
        true,
      );

      const payload = (await response.json()) as SessionResponse & {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "Unable to request a droplet");
      }

      setSession(payload.session);
      setMessage("Droplet requested. It will appear as ready when provisioning finishes.");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to request a droplet",
      );
    } finally {
      setLoadingAction(null);
    }
  }

  async function handleRefreshDroplet() {
    if (!accessToken) return;
    setLoadingAction("fetch");
    setError(null);
    setMessage(null);

    try {
      const response = await apiFetch("/api/vps/active", undefined, true);
      if (response.status === 404) {
        setSession(null);
        setMessage("You don’t have an active droplet right now.");
        return;
      }
      const payload = (await response.json()) as SessionResponse & {
        error?: string;
      };
      if (!response.ok) {
        setError(payload.error ?? "Unable to load your droplet");
        return;
      }
      setSession(payload.session);
      setMessage("Droplet status updated.");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to refresh your droplet",
      );
    } finally {
      setLoadingAction(null);
    }
  }

  async function handleDestroySession(): Promise<boolean> {
    if (!session) {
      setError("No droplet to release.");
      setMessage(null);
      return false;
    }

    setLoadingAction("destroy");
    setError(null);
    setMessage(null);

    try {
      const response = await apiFetch(
        `/api/vps/${session.id}`,
        {
          method: "DELETE",
        },
        true,
      );

      const payload = (await response.json()) as {
        success?: boolean;
        id?: number;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error ?? "Unable to release the droplet");
      }

      setSession(null);
      setMessage("Droplet released and removed from your account.");
      return true;
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to release the droplet",
      );
      return false;
    } finally {
      setLoadingAction(null);
    }
  }

  async function handleRegister(name: string, email: string, password: string) {
    setLoadingAuth("register");
    setError(null);
    setMessage(null);

    try {
      const response = await apiFetch("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ name, email, password }),
      });

      const payload = (await response.json()) as ApiEnvelope<{
        user: AuthUser;
        verificationToken: string;
      }>;

      if (!response.ok) {
        throw new Error(payload.error ?? "Unable to register");
      }

      setMessage("Check your email for the verification link or token, then sign in.");
      setAuthMode("verify");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to register",
      );
    } finally {
      setLoadingAuth(null);
    }
  }

  async function handleVerifyEmail(token: string) {
    if (!token.trim()) {
      setError("Enter the token from your email.");
      return;
    }

    setLoadingAuth("verify");
    setError(null);
    setMessage(null);

    try {
      const response = await apiFetch(
        `/api/auth/verify-email/${encodeURIComponent(token.trim())}`,
      );
      const payload = (await response.json()) as ApiEnvelope<AuthUser>;

      if (!response.ok) {
        throw new Error(payload.error ?? "Unable to verify email");
      }

      setMessage("You’re verified. You can sign in now.");
      setAuthMode("login");
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to verify email",
      );
    } finally {
      setLoadingAuth(null);
    }
  }

  async function handleLogin(email: string, password: string) {
    setLoadingAuth("login");
    setError(null);
    setMessage(null);

    try {
      const response = await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });

      const payload = (await response.json()) as ApiEnvelope<{
        user: AuthUser;
        accessToken: string;
      }>;

      if (!response.ok || !payload.data?.accessToken || !payload.data.user) {
        throw new Error(payload.error ?? "Unable to log in");
      }

      saveAccessToken(payload.data.accessToken);
      setUser(payload.data.user);
      setMessage("Signed in.");
      await fetchActiveSession();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to log in",
      );
    } finally {
      setLoadingAuth(null);
    }
  }

  async function handleLogout() {
    setLoadingAuth("logout");
    setError(null);
    setMessage(null);

    try {
      await apiFetch("/api/auth/logout", { method: "POST" }, true);
      saveAccessToken(null);
      setUser(null);
      setSession(null);
      setMessage("Signed out.");
    } catch {
      saveAccessToken(null);
      setUser(null);
      setSession(null);
    } finally {
      setLoadingAuth(null);
    }
  }

  return (
    <main className="relative min-h-0 flex-1 bg-background text-foreground">
      <div
        className="pointer-events-none fixed inset-0 -z-10 bg-gradient-to-b from-primary/10 to-transparent"
        aria-hidden
      />

      <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            {user ? "Your droplet" : "Droplet access"}
          </h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            {user
              ? "One account, one live droplet at a time, up to one hour. When it’s ready, open Terminal and start working on the instance."
              : "Create an account, sign in, and request a server. We enforce a single instance per user so the pool stays fair."}
          </p>
        </div>

        <div className="flex flex-col gap-4">
          {error && (
            <Alert variant="destructive">
              <AlertTitle>Something went wrong</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {message && (
            <Alert>
              <AlertTitle>Update</AlertTitle>
              <AlertDescription>{message}</AlertDescription>
            </Alert>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          {!user ? (
            <Tabs
              value={authMode}
              onValueChange={(v) =>
                setAuthMode(v as "login" | "register" | "verify")
              }
              className="w-full"
            >
              <TabsList variant="line" className="w-full justify-start sm:w-auto">
                <TabsTrigger value="login">Sign in</TabsTrigger>
                <TabsTrigger value="register">Create account</TabsTrigger>
                <TabsTrigger value="verify">Verify email</TabsTrigger>
              </TabsList>
              <TabsContent value="login" className="mt-6">
                <div className="flex flex-col items-stretch sm:items-center">
                  <LoginCard
                    onLogin={handleLogin}
                    isLoading={loadingAuth === "login"}
                    onToggleMode={() => setAuthMode("register")}
                  />
                </div>
              </TabsContent>
              <TabsContent value="register" className="mt-6">
                <div className="flex flex-col items-stretch sm:items-center">
                  <RegisterCard
                    onRegister={handleRegister}
                    isLoading={loadingAuth === "register"}
                    onToggleMode={() => setAuthMode("login")}
                  />
                </div>
              </TabsContent>
              <TabsContent value="verify" className="mt-6">
                <div className="flex flex-col items-stretch sm:items-center">
                  <VerificationCard
                    onVerify={handleVerifyEmail}
                    isLoading={loadingAuth === "verify"}
                  />
                </div>
              </TabsContent>
            </Tabs>
          ) : (
            <div className="flex flex-col gap-6">
              <DashboardCard
                user={user}
                onLogout={handleLogout}
                isLoading={loadingAuth === "logout"}
              />

              <SessionCard
                session={session}
                onRequestVps={handleRequestVps}
                onFetchSession={handleRefreshDroplet}
                onDestroySession={handleDestroySession}
                isLoading={loadingAction}
                clockNow={clockNow}
              />
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
