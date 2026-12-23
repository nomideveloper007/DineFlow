import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Loader2, Lock, ShieldCheck, UtensilsCrossed } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { ErrorAlert, SupabaseSetupBanner } from "@/components/shared/page-states";
import {
  isSupabaseBrowserConfigured,
  signOutCurrentUser,
  useViewerSession,
  VIEWER_QUERY_KEY,
} from "@/lib/auth/client-auth";
import {
  claimSuperAdminBootstrapFn,
  getViewerContextFn,
} from "@/modules/authentication/authentication.functions";
import { loginSchema, type LoginInput } from "@/modules/authentication/authentication.schema";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [{ title: "Sign In — DineFlow" }],
  }),
  component: LoginScreen,
});

function LoginScreen() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const viewer = useViewerSession();
  const [authError, setAuthError] = useState<string | null>(null);
  const [claimingBootstrap, setClaimingBootstrap] = useState(false);

  const browserConfigured = isSupabaseBrowserConfigured();

  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const onSubmit = async (values: LoginInput) => {
    setAuthError(null);
    if (!browserConfigured) {
      setAuthError("Supabase environment variables are missing in .env.");
      return;
    }

    const { supabase } = await import("@/integrations/supabase/client");
    const { error } = await supabase.auth.signInWithPassword({
      email: values.email,
      password: values.password,
    });

    if (error) {
      setAuthError(
        error.message === "Invalid login credentials"
          ? "Invalid email or password. Verify your credentials and try again."
          : error.message,
      );
      return;
    }

    const summary = await getViewerContextFn();
    await queryClient.invalidateQueries({ queryKey: VIEWER_QUERY_KEY });

    if (summary.isPlatformAdmin) {
      toast.success("Welcome back, Super Admin.");
      await navigate({ to: "/super-admin/dashboard" });
      return;
    }

    if (summary.memberships.length > 0) {
      toast.success("Signed in to restaurant workspace.");
      const isKitchenOnly = summary.memberships.every((m) => m.role === "kitchen");
      const isStaffOnly = summary.memberships.every((m) => m.role === "staff");
      await navigate({
        to: isKitchenOnly
          ? "/kitchen/dashboard"
          : isStaffOnly
            ? "/staff/dashboard"
            : "/owner/dashboard",
      });
      return;
    }

    if (summary.canBootstrapSuperAdmin) {
      toast.info("Account verified. Activate your initial Super Admin role below.");
      return;
    }

    setAuthError(
      "Signed in, but no Super Admin or restaurant membership is assigned to this account. Open your restaurant invitation link to activate access.",
    );
  };

  const handleBootstrapClaim = async () => {
    setClaimingBootstrap(true);
    try {
      const res = await claimSuperAdminBootstrapFn();
      if (!res.ok) {
        setAuthError(res.error.message);
        return;
      }
      await queryClient.invalidateQueries({ queryKey: VIEWER_QUERY_KEY });
      toast.success("Initial Platform Super Admin activated.");
      await navigate({ to: "/super-admin/dashboard" });
    } finally {
      setClaimingBootstrap(false);
    }
  };

  const session = viewer.data;

  return (
    <div className="flex min-h-screen flex-col justify-center bg-background px-4 py-12 sm:px-6">
      <div className="mx-auto w-full max-w-md space-y-6">
        <div className="text-center">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <span className="text-xl font-bold tracking-tight text-foreground">DineFlow</span>
          </Link>
          <h1 className="mt-5 text-2xl font-bold tracking-tight text-foreground">
            Sign in to your account
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Platform Super Admin &amp; Restaurant Owner Portal
          </p>
        </div>

        {!browserConfigured || (session && !session.configured) ? <SupabaseSetupBanner /> : null}

        {session?.authenticated && session.canBootstrapSuperAdmin ? (
          <div className="rounded-2xl border border-blue-200 bg-blue-50 p-5 text-sm">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <div className="space-y-3">
                <div>
                  <p className="font-semibold text-foreground">
                    Initial Super Admin Bootstrap Ready
                  </p>
                  <p className="mt-0.5 text-muted-foreground">
                    Your verified email (<strong>{session.user?.email}</strong>) is authorized to
                    claim first-time Platform Super Admin access.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={claimingBootstrap}
                  onClick={() => void handleBootstrapClaim()}
                >
                  {claimingBootstrap ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Activating...
                    </>
                  ) : (
                    "Claim Super Admin Access"
                  )}
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        <div className="rounded-2xl border border-border bg-card p-7 shadow-xs sm:p-8">
          {authError ? (
            <div className="mb-5">
              <ErrorAlert title="Authentication Notice" message={authError} />
            </div>
          ) : null}

          {session?.authenticated && (session.isPlatformAdmin || session.memberships.length > 0) ? (
            <div className="space-y-4 text-center">
              <p className="text-sm text-muted-foreground">
                You are already signed in as{" "}
                <strong className="text-foreground">{session.user?.email}</strong>.
              </p>
              <div className="flex flex-col gap-2.5">
                <Button asChild className="w-full">
                  <Link
                    to={session.isPlatformAdmin ? "/super-admin/dashboard" : "/owner/dashboard"}
                  >
                    Continue to Dashboard
                  </Link>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => void signOutCurrentUser().then(() => viewer.refetch())}
                >
                  Sign out &amp; switch account
                </Button>
              </div>
            </div>
          ) : (
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email address</FormLabel>
                      <FormControl>
                        <Input
                          type="email"
                          autoComplete="email"
                          placeholder="you@restaurant.com"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center justify-between">
                        <FormLabel>Password</FormLabel>
                        <Link
                          to="/forgot-password"
                          className="text-xs font-medium text-primary hover:underline"
                        >
                          Forgot password?
                        </Link>
                      </div>
                      <FormControl>
                        <PasswordInput
                          autoComplete="current-password"
                          placeholder="Enter your password"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <Button
                  type="submit"
                  className="mt-2 w-full"
                  disabled={form.formState.isSubmitting || !browserConfigured}
                >
                  {form.formState.isSubmitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Signing in...
                    </>
                  ) : (
                    <>
                      <Lock className="mr-2 h-4 w-4" />
                      Sign in
                    </>
                  )}
                </Button>
              </form>
            </Form>
          )}
        </div>

        <p className="text-center text-xs text-muted-foreground">
          Restaurant registration is invite-only and provisioned by DineFlow Platform
          Administrators.
        </p>
      </div>
    </div>
  );
}
