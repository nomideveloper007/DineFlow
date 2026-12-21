import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Building2, Lock, ShieldCheck, UtensilsCrossed } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SupabaseSetupBanner } from "@/components/shared/page-states";
import { signOutCurrentUser, useViewerSession } from "@/lib/auth/client-auth";
import { claimSuperAdminBootstrapFn } from "@/modules/authentication/authentication.functions";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [{ title: "DineFlow — Enterprise Restaurant SaaS Platform" }],
  }),
  component: HomeWorkspaceGate,
});

function HomeWorkspaceGate() {
  const viewer = useViewerSession();
  const navigate = useNavigate();
  const [claiming, setClaiming] = useState(false);

  const handleClaimBootstrap = async () => {
    setClaiming(true);
    try {
      const res = await claimSuperAdminBootstrapFn();
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success("Platform Super Admin access activated.");
      await viewer.refetch();
      await navigate({ to: "/super-admin/dashboard" });
    } finally {
      setClaiming(false);
    }
  };

  const session = viewer.data;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-2xs">
              <UtensilsCrossed className="h-4 w-4" />
            </div>
            <span className="text-lg font-bold tracking-tight text-foreground">DineFlow</span>
          </div>
          <div className="flex items-center gap-3">
            {session?.authenticated ? (
              <>
                {session.isPlatformAdmin ? (
                  <Button asChild size="sm">
                    <Link to="/super-admin/dashboard">
                      Super Admin Console
                      <ArrowRight className="ml-1.5 h-4 w-4" />
                    </Link>
                  </Button>
                ) : session.memberships.length > 0 ? (
                  <Button asChild size="sm">
                    <Link to="/owner/dashboard">
                      Restaurant Workspace
                      <ArrowRight className="ml-1.5 h-4 w-4" />
                    </Link>
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void signOutCurrentUser().then(() => viewer.refetch())}
                >
                  Sign out
                </Button>
              </>
            ) : (
              <Button asChild size="sm">
                <Link to="/login">
                  Sign in
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <div className="w-full max-w-4xl space-y-8">
          {session && !session.configured ? <SupabaseSetupBanner /> : null}

          {session?.authenticated && session.canBootstrapSuperAdmin ? (
            <div className="rounded-2xl border border-blue-200 bg-blue-50/90 p-6 shadow-xs">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                    First-Time Setup
                  </p>
                  <h2 className="mt-1 text-lg font-bold text-foreground">
                    Claim Initial Platform Super Admin Access
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Signed in as <strong>{session.user?.email}</strong>, matching the configured
                    bootstrap administrator email.
                  </p>
                </div>
                <Button
                  type="button"
                  disabled={claiming}
                  onClick={() => void handleClaimBootstrap()}
                >
                  {claiming ? "Activating..." : "Activate Super Admin"}
                </Button>
              </div>
            </div>
          ) : null}

          <div className="rounded-2xl border border-border bg-card p-8 shadow-xs sm:p-10">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-accent px-3 py-1 text-xs font-semibold text-primary">
              <ShieldCheck className="h-3.5 w-3.5" />
              Enterprise Multi-Tenant Restaurant Platform
            </span>
            <h1 className="mt-4 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              Centralized restaurant onboarding &amp; multi-branch operations.
            </h1>
            <p className="mt-3 max-w-2xl text-base text-muted-foreground">
              DineFlow isolates each restaurant tenant with strict server-side authorization,
              PostgreSQL Row-Level Security, cryptographic single-use invitations, and full
              operational audit logging.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              {session?.authenticated && session.isPlatformAdmin ? (
                <Button asChild size="lg">
                  <Link to="/super-admin/dashboard">
                    Open Super Admin Dashboard
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              ) : session?.authenticated && session.memberships.length > 0 ? (
                <Button asChild size="lg">
                  <Link to="/owner/dashboard">
                    Open Restaurant Dashboard
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              ) : (
                <Button asChild size="lg">
                  <Link to="/login">
                    Sign In to Workspace
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              )}
            </div>

            <div className="mt-10 grid gap-4 border-t border-border pt-8 sm:grid-cols-3">
              <div className="rounded-xl bg-secondary/60 p-4">
                <ShieldCheck className="h-5 w-5 text-primary" />
                <h3 className="mt-2.5 text-sm font-semibold text-foreground">
                  Admin-Controlled Onboarding
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  No public self-registration. Platform Super Admins provision restaurants, first
                  branches, and owner invitations atomically.
                </p>
              </div>
              <div className="rounded-xl bg-secondary/60 p-4">
                <Lock className="h-5 w-5 text-primary" />
                <h3 className="mt-2.5 text-sm font-semibold text-foreground">
                  Strict Tenant Isolation
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Restaurant Owners and Branch Managers access exclusively their assigned tenant,
                  enforced in both server services and Postgres RLS.
                </p>
              </div>
              <div className="rounded-xl bg-secondary/60 p-4">
                <Building2 className="h-5 w-5 text-primary" />
                <h3 className="mt-2.5 text-sm font-semibold text-foreground">
                  Branch &amp; Geofence Ready
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Configure branch coordinates, IANA timezones, and geofence radii with immutable
                  audit history.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
