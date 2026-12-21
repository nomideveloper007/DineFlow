import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Loader2,
  ShieldAlert,
  UserCheck,
  UtensilsCrossed,
} from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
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
import { RoleBadge } from "@/components/shared/status-badge";
import { ErrorAlert, SupabaseSetupBanner } from "@/components/shared/page-states";
import {
  isSupabaseBrowserConfigured,
  signOutCurrentUser,
  useViewerSession,
  VIEWER_QUERY_KEY,
} from "@/lib/auth/client-auth";
import {
  acceptInvitationFn,
  activateInvitedAccountFn,
  validateInvitationFn,
} from "@/modules/invitations/invitation.functions";
import {
  activateInvitedAccountSchema,
  type ActivateInvitedAccountInput,
} from "@/modules/invitations/invitation.schema";
import type { InvitationInvalidReason } from "@/modules/invitations/invitation.types";

const searchSchema = z.object({
  token: z.string().optional(),
});

const existingSignInSchema = z.object({
  password: z.string().min(8, "Enter your account password."),
});

type ExistingSignInValues = z.infer<typeof existingSignInSchema>;

export const Route = createFileRoute("/accept-invitation")({
  validateSearch: (search: Record<string, unknown>) => searchSchema.parse(search),
  head: () => ({
    meta: [{ title: "Accept Restaurant Invitation — DineFlow" }],
  }),
  component: AcceptInvitationScreen,
});

function AcceptInvitationScreen() {
  const { token } = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const viewer = useViewerSession();
  const browserConfigured = isSupabaseBrowserConfigured();

  const [mode, setMode] = useState<"activate" | "signin">("activate");
  const [actionError, setActionError] = useState<string | null>(null);
  const [acceptingDirect, setAcceptingDirect] = useState(false);

  const normalizedToken = token?.trim() ?? "";

  const validationQuery = useQuery({
    queryKey: ["dineflow", "invitation-validation", normalizedToken],
    queryFn: () => validateInvitationFn({ data: { token: normalizedToken } }),
    enabled: normalizedToken.length >= 32,
    retry: false,
  });

  const activateForm = useForm<ActivateInvitedAccountInput>({
    resolver: zodResolver(activateInvitedAccountSchema),
    defaultValues: {
      token: normalizedToken,
      fullName: "",
      phone: "",
      password: "",
      confirmPassword: "",
    },
  });

  const signInForm = useForm<ExistingSignInValues>({
    resolver: zodResolver(existingSignInSchema),
    defaultValues: {
      password: "",
    },
  });

  const completeAcceptance = async () => {
    const acceptRes = await acceptInvitationFn({ data: { token: normalizedToken } });
    if (!acceptRes.ok) {
      setActionError(acceptRes.error.message);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: VIEWER_QUERY_KEY });
    toast.success("Invitation accepted! Welcome to your restaurant workspace.");
    await navigate({ to: "/owner/dashboard" });
  };

  const handleActivateNewAccount = async (values: ActivateInvitedAccountInput) => {
    setActionError(null);
    if (!browserConfigured) {
      setActionError("Supabase environment variables are missing in .env.");
      return;
    }

    const activationRes = await activateInvitedAccountFn({
      data: { ...values, token: normalizedToken },
    });

    if (!activationRes.ok) {
      if (activationRes.error.code === "CONFLICT") {
        setMode("signin");
      }
      setActionError(activationRes.error.message);
      return;
    }

    const { supabase } = await import("@/integrations/supabase/client");
    const { error: signInErr } = await supabase.auth.signInWithPassword({
      email: activationRes.data.email,
      password: values.password,
    });

    if (signInErr) {
      setActionError(signInErr.message);
      return;
    }

    await completeAcceptance();
  };

  const handleExistingSignInAndAccept = async (
    invitedEmail: string,
    values: ExistingSignInValues,
  ) => {
    setActionError(null);
    if (!browserConfigured) {
      setActionError("Supabase environment variables are missing in .env.");
      return;
    }

    const { supabase } = await import("@/integrations/supabase/client");
    const { error: signInErr } = await supabase.auth.signInWithPassword({
      email: invitedEmail,
      password: values.password,
    });

    if (signInErr) {
      setActionError(
        signInErr.message === "Invalid login credentials"
          ? "Incorrect password for this invited email address."
          : signInErr.message,
      );
      return;
    }

    await completeAcceptance();
  };

  const handleDirectAccept = async () => {
    setActionError(null);
    setAcceptingDirect(true);
    try {
      await completeAcceptance();
    } finally {
      setAcceptingDirect(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-background px-4 py-12 sm:px-6">
      <div className="mx-auto w-full max-w-lg space-y-6">
        <div className="text-center">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <span className="text-xl font-bold tracking-tight text-foreground">DineFlow</span>
          </Link>
          <h1 className="mt-5 text-2xl font-bold tracking-tight text-foreground">
            Restaurant Invitation
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Verify your invitation and activate access to your assigned restaurant.
          </p>
        </div>

        {!browserConfigured ? <SupabaseSetupBanner /> : null}

        <div className="rounded-2xl border border-border bg-card p-7 shadow-xs sm:p-8">
          {normalizedToken.length < 32 ? (
            <InvalidInvitationState reason="not_found" />
          ) : validationQuery.isLoading ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
              <p className="mt-3 text-sm font-medium text-muted-foreground">
                Validating cryptographic invitation token...
              </p>
            </div>
          ) : !validationQuery.data?.ok ? (
            <ErrorAlert
              title="Unable to validate invitation"
              message={
                validationQuery.data?.error.message ?? "Server could not validate this invitation."
              }
              onRetry={() => void validationQuery.refetch()}
            />
          ) : !validationQuery.data.data.valid ? (
            <InvalidInvitationState
              reason={validationQuery.data.data.reason}
              restaurantName={validationQuery.data.data.invitation?.restaurantName}
              email={validationQuery.data.data.invitation?.email}
            />
          ) : (
            (() => {
              const invite = validationQuery.data.data.invitation;
              const signedInUser = viewer.data?.user;
              const emailMatches = signedInUser?.email.toLowerCase() === invite.email.toLowerCase();

              return (
                <div className="space-y-6">
                  {/* Verified Invitation Details Header */}
                  <div className="rounded-xl border border-blue-100 bg-secondary/70 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
                          <Building2 className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-foreground">
                            {invite.restaurant.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Invited email: <strong>{invite.email}</strong>
                          </p>
                        </div>
                      </div>
                      <RoleBadge role={invite.role} />
                    </div>
                    <div className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Clock className="h-3.5 w-3.5" />
                      <span>Expires {new Date(invite.expiresAt).toLocaleString()}</span>
                    </div>
                  </div>

                  {actionError ? (
                    <ErrorAlert title="Invitation Acceptance Issue" message={actionError} />
                  ) : null}

                  {/* Signed-in state vs Account activation / Sign-in state */}
                  {signedInUser ? (
                    emailMatches ? (
                      <div className="space-y-4">
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-950">
                          <div className="flex items-center gap-2 font-semibold">
                            <UserCheck className="h-4 w-4 text-emerald-600" />
                            Verified email match ({signedInUser.email})
                          </div>
                          <p className="mt-1 text-xs text-emerald-800">
                            Accepting will atomically link your account to{" "}
                            <strong>{invite.restaurant.name}</strong> and consume this single-use
                            token.
                          </p>
                        </div>
                        <Button
                          type="button"
                          className="w-full"
                          disabled={acceptingDirect}
                          onClick={() => void handleDirectAccept()}
                        >
                          {acceptingDirect ? (
                            <>
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              Activating workspace...
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="mr-2 h-4 w-4" />
                              Accept Invitation &amp; Open Dashboard
                            </>
                          )}
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                          <div className="flex items-center gap-2 font-semibold">
                            <AlertTriangle className="h-4 w-4 text-amber-600" />
                            Signed-in email mismatch
                          </div>
                          <p className="mt-1 text-xs text-amber-800">
                            You are currently signed in as <strong>{signedInUser.email}</strong>,
                            but this invitation is strictly bound to <strong>{invite.email}</strong>
                            .
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full"
                          onClick={() => void signOutCurrentUser().then(() => viewer.refetch())}
                        >
                          Sign out &amp; continue as {invite.email}
                        </Button>
                      </div>
                    )
                  ) : (
                    <div className="space-y-5">
                      <div className="grid grid-cols-2 gap-1 rounded-lg bg-secondary p-1">
                        <button
                          type="button"
                          onClick={() => {
                            setActionError(null);
                            setMode("activate");
                          }}
                          className={`rounded-md py-2 text-xs font-semibold transition-colors ${
                            mode === "activate"
                              ? "bg-card text-foreground shadow-2xs"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          New Account Setup
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActionError(null);
                            setMode("signin");
                          }}
                          className={`rounded-md py-2 text-xs font-semibold transition-colors ${
                            mode === "signin"
                              ? "bg-card text-foreground shadow-2xs"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          Existing Account
                        </button>
                      </div>

                      {mode === "activate" ? (
                        <Form {...activateForm}>
                          <form
                            onSubmit={activateForm.handleSubmit(handleActivateNewAccount)}
                            className="space-y-4"
                            noValidate
                          >
                            <div>
                              <label className="text-sm font-medium text-foreground">
                                Verified Email
                              </label>
                              <Input
                                type="email"
                                value={invite.email}
                                disabled
                                className="mt-1.5 bg-secondary/60"
                              />
                            </div>

                            <FormField
                              control={activateForm.control}
                              name="fullName"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Full name</FormLabel>
                                  <FormControl>
                                    <Input placeholder="Ayesha Khan" {...field} />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            <FormField
                              control={activateForm.control}
                              name="phone"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Phone number (optional)</FormLabel>
                                  <FormControl>
                                    <Input placeholder="+92 300 1234567" {...field} />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            <div className="grid gap-4 sm:grid-cols-2">
                              <FormField
                                control={activateForm.control}
                                name="password"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Create password</FormLabel>
                                    <FormControl>
                                      <Input
                                        type="password"
                                        autoComplete="new-password"
                                        placeholder="Min. 8 characters"
                                        {...field}
                                      />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />

                              <FormField
                                control={activateForm.control}
                                name="confirmPassword"
                                render={({ field }) => (
                                  <FormItem>
                                    <FormLabel>Confirm password</FormLabel>
                                    <FormControl>
                                      <Input
                                        type="password"
                                        autoComplete="new-password"
                                        placeholder="Repeat password"
                                        {...field}
                                      />
                                    </FormControl>
                                    <FormMessage />
                                  </FormItem>
                                )}
                              />
                            </div>

                            <Button
                              type="submit"
                              className="w-full"
                              disabled={activateForm.formState.isSubmitting}
                            >
                              {activateForm.formState.isSubmitting ? (
                                <>
                                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                  Activating &amp; accepting...
                                </>
                              ) : (
                                "Activate Account & Accept Invitation"
                              )}
                            </Button>
                          </form>
                        </Form>
                      ) : (
                        <Form {...signInForm}>
                          <form
                            onSubmit={signInForm.handleSubmit((vals) =>
                              handleExistingSignInAndAccept(invite.email, vals),
                            )}
                            className="space-y-4"
                            noValidate
                          >
                            <div>
                              <label className="text-sm font-medium text-foreground">
                                Invited Email
                              </label>
                              <Input
                                type="email"
                                value={invite.email}
                                disabled
                                className="mt-1.5 bg-secondary/60"
                              />
                            </div>

                            <FormField
                              control={signInForm.control}
                              name="password"
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Password</FormLabel>
                                  <FormControl>
                                    <Input
                                      type="password"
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
                              className="w-full"
                              disabled={signInForm.formState.isSubmitting}
                            >
                              {signInForm.formState.isSubmitting ? (
                                <>
                                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                  Signing in &amp; accepting...
                                </>
                              ) : (
                                "Sign In & Accept Invitation"
                              )}
                            </Button>
                          </form>
                        </Form>
                      )}
                    </div>
                  )}
                </div>
              );
            })()
          )}
        </div>
      </div>
    </div>
  );
}

function InvalidInvitationState({
  reason,
  restaurantName,
  email,
}: {
  reason: InvitationInvalidReason;
  restaurantName?: string | undefined;
  email?: string | undefined;
}) {
  const copy: Record<InvitationInvalidReason, { title: string; detail: string }> = {
    not_found: {
      title: "Invalid or missing invitation link",
      detail:
        "This invitation link is malformed or does not match any active invitation record. Request a fresh invitation link from your administrator.",
    },
    expired: {
      title: "This invitation has expired",
      detail: `The invitation${restaurantName ? ` for ${restaurantName}` : ""} has passed its expiration time. Ask the administrator to issue a new invitation.`,
    },
    revoked: {
      title: "This invitation was revoked",
      detail: `An administrator revoked this invitation${email ? ` (${email})` : ""}, so it can no longer be accepted.`,
    },
    already_accepted: {
      title: "Invitation already used",
      detail:
        "Single-use invitation tokens cannot be reused. If you already activated your account, sign in directly below.",
    },
    restaurant_inactive: {
      title: "Restaurant is not currently active",
      detail:
        "Invitations cannot be accepted while the target restaurant is suspended or inactive.",
    },
  };

  const info = copy[reason];

  return (
    <div className="space-y-4 py-4 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
        <ShieldAlert className="h-6 w-6" />
      </div>
      <div className="space-y-1.5">
        <h2 className="text-lg font-bold text-foreground">{info.title}</h2>
        <p className="text-sm text-muted-foreground">{info.detail}</p>
      </div>
      <div className="pt-2">
        <Button asChild variant="outline">
          <Link to="/login">Go to Sign In</Link>
        </Button>
      </div>
    </div>
  );
}
