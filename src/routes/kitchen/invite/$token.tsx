import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  CheckCircle2,
  ChefHat,
  Loader2,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { DashboardLoadingSkeleton, ErrorAlert } from "@/components/shared/page-states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import {
  isSupabaseBrowserConfigured,
  signOutCurrentUser,
  useViewerSession,
  VIEWER_QUERY_KEY,
} from "@/lib/auth/client-auth";
import { STAFF_ROLE_LABELS } from "@/modules/staff/staff-permissions";
import {
  acceptStaffInvitationFn,
  validateStaffInvitationTokenFn,
} from "@/modules/staff/staff.functions";
import type { StaffRole } from "@/types/domain";

export const Route = createFileRoute("/kitchen/invite/$token")({
  head: () => ({
    meta: [{ title: "Accept Staff Invitation — DineFlow" }],
  }),
  component: KitchenInviteAcceptScreen,
});

function KitchenInviteAcceptScreen() {
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const viewer = useViewerSession();

  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [existingMode, setExistingMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const validationQuery = useQuery({
    queryKey: ["staff-invite-validation", token],
    queryFn: () => validateStaffInvitationTokenFn({ data: { token } }),
    retry: false,
  });

  const handleAccept = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitError(null);
    setSubmitting(true);

    try {
      const validation = validationQuery.data;
      const inviteDetails = validation?.invitation;
      if (!validation?.valid || !inviteDetails?.email) {
        setSubmitError("This invitation is no longer valid.");
        return;
      }

      if (!viewer.data?.authenticated && existingMode) {
        if (!isSupabaseBrowserConfigured()) {
          setSubmitError("Supabase environment variables are missing.");
          return;
        }
        const { supabase } = await import("@/integrations/supabase/client");
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: inviteDetails.email,
          password,
        });
        if (signInErr) {
          setSubmitError(signInErr.message);
          return;
        }
      }

      const res = await acceptStaffInvitationFn({
        data: {
          token,
          fullName: fullName.trim() || undefined,
          password: viewer.data?.authenticated || existingMode ? undefined : password,
        },
      });

      if (!res.ok) {
        setSubmitError(res.error.message);
        return;
      }

      if (!viewer.data?.authenticated && !existingMode && password && isSupabaseBrowserConfigured()) {
        const { supabase } = await import("@/integrations/supabase/client");
        await supabase.auth.signInWithPassword({
          email: inviteDetails.email,
          password,
        });
      }

      await queryClient.invalidateQueries({ queryKey: VIEWER_QUERY_KEY });
      toast.success("Invitation accepted! Redirecting to your workspace...");
      await navigate({ to: res.data.redirectTo });
    } finally {
      setSubmitting(false);
    }
  };

  if (validationQuery.isLoading) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <DashboardLoadingSkeleton />
      </div>
    );
  }

  const validation = validationQuery.data;
  const inviteDetails = validation?.invitation;

  if (!validation?.valid || !inviteDetails) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-slate-900">
            Invitation Unavailable
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {validation?.message ??
              "This invitation link is invalid, expired, revoked, or has already been used."}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            Please ask your restaurant owner to generate a fresh invitation link.
          </p>
          <div className="mt-5">
            <Link to="/kitchen/login">
              <Button variant="outline" className="w-full">
                Go to Kitchen Login
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const roleLabel =
    STAFF_ROLE_LABELS[inviteDetails.staffRole as StaffRole] ?? inviteDetails.staffRole;

  const signedInEmail = viewer.data?.authenticated
    ? viewer.data.user?.email?.toLowerCase() ?? null
    : null;
  const isWrongSignedInUser =
    Boolean(signedInEmail) &&
    signedInEmail !== inviteDetails.email.toLowerCase();

  const handleSwitchAccount = async () => {
    setSubmitError(null);
    await signOutCurrentUser();
    queryClient.clear();
    await queryClient.invalidateQueries({ queryKey: VIEWER_QUERY_KEY });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-sm">
            <ChefHat className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">
            Join {inviteDetails.restaurantName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            You have been invited as{" "}
            <span className="font-semibold text-slate-900">{roleLabel}</span>
            {inviteDetails.branchName ? ` at ${inviteDetails.branchName}` : ""}.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-blue-600" />
              <span>Bound to: {inviteDetails.email}</span>
            </div>
            <Badge className="bg-blue-600 text-white">{roleLabel}</Badge>
          </div>

          {submitError ? (
            <div className="mb-4">
              <ErrorAlert message={submitError} />
            </div>
          ) : null}

          {isWrongSignedInUser ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-900">
                You are currently signed in as{" "}
                <span className="font-semibold">{viewer.data?.user?.email}</span>, but
                this invitation is bound to{" "}
                <span className="font-semibold">{inviteDetails.email}</span>.
              </div>
              <Button
                type="button"
                variant="outline"
                className="w-full border-slate-300 text-slate-800 hover:bg-slate-50"
                onClick={() => void handleSwitchAccount()}
              >
                <LogOut className="mr-2 h-4 w-4" />
                Sign Out & Continue as {inviteDetails.email}
              </Button>
            </div>
          ) : (
            <form onSubmit={handleAccept} className="space-y-4">
              {!viewer.data?.authenticated ? (
                <>
                  {!existingMode ? (
                    <div className="space-y-1.5">
                      <Label htmlFor="invite-full-name">Full Name</Label>
                      <Input
                        id="invite-full-name"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Bilal Ahmed"
                      />
                    </div>
                  ) : null}

                  <div className="space-y-1.5">
                    <Label htmlFor="invite-password">
                      {existingMode ? "Your Account Password" : "Create Password"}
                    </Label>
                    <PasswordInput
                      id="invite-password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        existingMode
                          ? "Enter your existing password"
                          : "Minimum 8 characters"
                      }
                    />
                  </div>

                  <div className="text-right">
                    <button
                      type="button"
                      onClick={() => setExistingMode((prev) => !prev)}
                      className="text-xs font-medium text-blue-600 hover:underline"
                    >
                      {existingMode
                        ? "New to DineFlow? Create password instead"
                        : "Already have a DineFlow account?"}
                    </button>
                  </div>
                </>
              ) : (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
                  Signed in as {viewer.data.user?.email ?? "your account"}. Click below to activate your membership.
                </div>
              )}

              <Button
                type="submit"
                className="w-full bg-blue-600 text-white hover:bg-blue-700"
                disabled={submitting}
              >
                {submitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Activating Access...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="mr-2 h-4 w-4" />
                    Accept Invitation & Continue
                  </>
                )}
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
