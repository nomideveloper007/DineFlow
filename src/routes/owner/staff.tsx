import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Loader2, MailPlus, Users, XCircle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DashboardLoadingSkeleton,
  EmptyState,
  ErrorAlert,
  InvitationDeliveryBanner,
  PageHeader,
} from "@/components/shared/page-states";
import { RoleBadge, StatusBadge } from "@/components/shared/status-badge";
import { useViewerSession } from "@/lib/auth/client-auth";
import type { EmailDeliveryResult } from "@/lib/email/resend.server";
import {
  createInvitationFn,
  listRestaurantInvitationsFn,
  revokeInvitationFn,
} from "@/modules/invitations/invitation.functions";
import { listRestaurantMembersFn } from "@/modules/memberships/membership.functions";

export const Route = createFileRoute("/owner/staff")({
  head: () => ({
    meta: [{ title: "Team & Manager Invitations — DineFlow" }],
  }),
  component: OwnerStaffScreen,
});

function OwnerStaffScreen() {
  const viewer = useViewerSession();
  const queryClient = useQueryClient();

  const membership = viewer.data?.memberships.find(
    (m) => m.role === "owner" || m.role === "manager",
  );
  const restaurantId = membership?.restaurantId ?? "";
  const canInviteManagers =
    membership?.role === "owner" && membership.restaurant.status === "active";

  const [managerEmail, setManagerEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [latestDelivery, setLatestDelivery] = useState<{
    delivery: EmailDeliveryResult;
    email: string;
  } | null>(null);

  const membersQuery = useQuery({
    queryKey: ["dineflow", "owner", "members", restaurantId],
    queryFn: () => listRestaurantMembersFn({ data: { restaurantId } }),
    enabled: Boolean(restaurantId),
  });

  const invitationsQuery = useQuery({
    queryKey: ["dineflow", "owner", "invitations", restaurantId],
    queryFn: () => listRestaurantInvitationsFn({ data: { restaurantId } }),
    enabled: Boolean(restaurantId),
  });

  const handleInviteManager = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managerEmail.trim() || !restaurantId) return;
    setSending(true);
    try {
      const res = await createInvitationFn({
        data: {
          restaurantId,
          email: managerEmail.trim(),
          role: "manager",
        },
      });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success("Manager invitation created.");
      setLatestDelivery({
        delivery: res.data.emailDelivery,
        email: managerEmail.trim(),
      });
      setManagerEmail("");
      await Promise.all([
        invitationsQuery.refetch(),
        queryClient.invalidateQueries({ queryKey: ["dineflow", "owner", "workspace"] }),
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleRevoke = async (invitationId: string) => {
    setRevokingId(invitationId);
    try {
      const res = await revokeInvitationFn({ data: { invitationId } });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success("Invitation revoked.");
      await Promise.all([
        invitationsQuery.refetch(),
        queryClient.invalidateQueries({ queryKey: ["dineflow", "owner", "workspace"] }),
      ]);
    } finally {
      setRevokingId(null);
    }
  };

  if (membersQuery.isLoading || invitationsQuery.isLoading) {
    return <DashboardLoadingSkeleton />;
  }

  if (!membersQuery.data?.ok) {
    return (
      <ErrorAlert
        title="Unable to load team members"
        message={membersQuery.data?.error.message ?? "Failed to fetch restaurant memberships."}
        onRetry={() => void membersQuery.refetch()}
      />
    );
  }

  const members = membersQuery.data.data;
  const invitations = invitationsQuery.data?.ok ? invitationsQuery.data.data : [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Team Access"
        title="Team & Manager Invitations"
        description="Review active restaurant memberships and invite Branch Managers via single-use tokens."
      />

      {latestDelivery ? (
        <InvitationDeliveryBanner
          delivered={latestDelivery.delivery.delivered}
          mode={latestDelivery.delivery.mode}
          inviteUrl={latestDelivery.delivery.inviteUrl}
          recipientEmail={latestDelivery.email}
          onDismiss={() => setLatestDelivery(null)}
        />
      ) : null}

      {canInviteManagers ? (
        <section className="rounded-xl border border-border bg-card p-6 shadow-2xs">
          <div className="flex items-center gap-2">
            <MailPlus className="h-4 w-4 text-primary" />
            <h2 className="text-base font-semibold text-foreground">Invite Branch Manager</h2>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Generates a single-use, 72-hour expiring manager invitation restricted strictly to the
            invited email address.
          </p>
          <form onSubmit={handleInviteManager} className="mt-4 flex max-w-lg gap-2.5">
            <Input
              type="email"
              value={managerEmail}
              onChange={(e) => setManagerEmail(e.target.value)}
              placeholder="manager@yourrestaurant.com"
              required
            />
            <Button type="submit" disabled={sending}>
              {sending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Sending...
                </>
              ) : (
                "Send Invite"
              )}
            </Button>
          </form>
        </section>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-6 shadow-2xs">
          <h2 className="text-base font-semibold text-foreground">
            Active Team Members ({members.length})
          </h2>
          <div className="mt-4">
            {members.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No team members"
                description="Active owners and branch managers appear here."
              />
            ) : (
              <div className="divide-y divide-border">
                {members.map((m) => (
                  <div key={m.id} className="flex items-center justify-between py-3 first:pt-0">
                    <div>
                      <p className="text-sm font-semibold text-foreground">{m.fullName}</p>
                      <p className="text-xs text-muted-foreground">
                        {m.phone ? `${m.phone} · ` : ""}Joined{" "}
                        {new Date(m.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <RoleBadge role={m.role} />
                      <StatusBadge status={m.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-6 shadow-2xs">
          <h2 className="text-base font-semibold text-foreground">
            Invitations ({invitations.length})
          </h2>
          <div className="mt-4 divide-y divide-border">
            {invitations.length === 0 ? (
              <p className="text-xs text-muted-foreground">No invitations sent yet.</p>
            ) : (
              invitations.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs first:pt-0"
                >
                  <div>
                    <p className="font-semibold text-foreground">{inv.email}</p>
                    <p className="text-muted-foreground">
                      Role: {inv.role} · Expires {new Date(inv.expiresAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={inv.status} />
                    {canInviteManagers && inv.status === "pending" ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={revokingId === inv.id}
                        onClick={() => void handleRevoke(inv.id)}
                        className="h-7 px-2 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <XCircle className="mr-1 h-3.5 w-3.5" />
                        Revoke
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
