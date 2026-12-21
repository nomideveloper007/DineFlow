import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowLeft,
  Building2,
  Loader2,
  MailPlus,
  MapPin,
  Shield,
  Users,
  XCircle,
} from "lucide-react";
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
import type { EmailDeliveryResult } from "@/lib/email/resend.server";
import { createInvitationFn, revokeInvitationFn } from "@/modules/invitations/invitation.functions";
import {
  getRestaurantByIdFn,
  updateRestaurantStatusFn,
} from "@/modules/restaurants/restaurant.functions";
import type { RestaurantStatus } from "@/types/domain";

export const Route = createFileRoute("/super-admin/restaurants/$restaurantId")({
  head: () => ({
    meta: [{ title: "Restaurant Details — DineFlow" }],
  }),
  component: RestaurantDetailScreen,
});

const STATUS_OPTIONS: RestaurantStatus[] = ["active", "suspended", "inactive", "pending"];

function RestaurantDetailScreen() {
  const { restaurantId } = Route.useParams();
  const queryClient = useQueryClient();

  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [newOwnerEmail, setNewOwnerEmail] = useState("");
  const [sendingInvite, setSendingInvite] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [latestDelivery, setLatestDelivery] = useState<{
    delivery: EmailDeliveryResult;
    email: string;
  } | null>(null);

  const detailQuery = useQuery({
    queryKey: ["dineflow", "super-admin", "restaurant-detail", restaurantId],
    queryFn: () => getRestaurantByIdFn({ data: { restaurantId } }),
  });

  const handleStatusChange = async (status: RestaurantStatus) => {
    setUpdatingStatus(true);
    try {
      const res = await updateRestaurantStatusFn({
        data: { restaurantId, status },
      });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success(`Restaurant status updated to ${status}.`);
      await Promise.all([
        detailQuery.refetch(),
        queryClient.invalidateQueries({ queryKey: ["dineflow", "super-admin"] }),
      ]);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleIssueOwnerInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOwnerEmail.trim()) return;
    setSendingInvite(true);
    try {
      const res = await createInvitationFn({
        data: {
          restaurantId,
          email: newOwnerEmail.trim(),
          role: "owner",
        },
      });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success("Owner invitation issued.");
      setLatestDelivery({
        delivery: res.data.emailDelivery,
        email: newOwnerEmail.trim(),
      });
      setNewOwnerEmail("");
      await detailQuery.refetch();
    } finally {
      setSendingInvite(false);
    }
  };

  const handleRevokeInvitation = async (invitationId: string) => {
    setRevokingId(invitationId);
    try {
      const res = await revokeInvitationFn({ data: { invitationId } });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success("Invitation revoked.");
      await detailQuery.refetch();
    } finally {
      setRevokingId(null);
    }
  };

  if (detailQuery.isLoading) {
    return <DashboardLoadingSkeleton />;
  }

  if (!detailQuery.data?.ok) {
    return (
      <ErrorAlert
        title="Unable to load restaurant details"
        message={detailQuery.data?.error.message ?? "Restaurant could not be loaded."}
        onRetry={() => void detailQuery.refetch()}
      />
    );
  }

  const { restaurant, branches, members, invitations, activityHistory } = detailQuery.data.data;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Tenant /${restaurant.slug}`}
        title={restaurant.name}
        description={`Created ${new Date(restaurant.createdAt).toLocaleString()} · Contact: ${restaurant.email}`}
        actions={
          <>
            <StatusBadge status={restaurant.status} />
            <Button asChild variant="outline" size="sm">
              <Link to="/super-admin/restaurants">
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                All Restaurants
              </Link>
            </Button>
          </>
        }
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

      {/* Top Grid: Restaurant Information & Status Controls */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-border bg-card p-6 shadow-2xs lg:col-span-2">
          <h2 className="text-base font-semibold text-foreground">Restaurant Information</h2>
          <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium text-muted-foreground uppercase">Name</dt>
              <dd className="mt-1 font-medium text-foreground">{restaurant.name}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground uppercase">Slug</dt>
              <dd className="mt-1 font-mono text-xs text-foreground">/{restaurant.slug}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground uppercase">Contact Email</dt>
              <dd className="mt-1 text-foreground">{restaurant.email}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground uppercase">Phone</dt>
              <dd className="mt-1 text-foreground">{restaurant.phone || "—"}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs font-medium text-muted-foreground uppercase">Address</dt>
              <dd className="mt-1 text-foreground">{restaurant.address || "—"}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-xl border border-border bg-card p-6 shadow-2xs">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-primary" />
            <h2 className="text-base font-semibold text-foreground">Operating Status</h2>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Suspending a restaurant immediately blocks owner/manager mutations and RLS write
            policies.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            {STATUS_OPTIONS.map((st) => (
              <Button
                key={st}
                type="button"
                size="sm"
                variant={restaurant.status === st ? "default" : "outline"}
                disabled={updatingStatus || restaurant.status === st}
                onClick={() => void handleStatusChange(st)}
                className="capitalize"
              >
                {st}
              </Button>
            ))}
          </div>
        </section>
      </div>

      {/* Owners & Members + Invitations */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-6 shadow-2xs">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            <h2 className="text-base font-semibold text-foreground">
              Owners &amp; Assigned Members ({members.length})
            </h2>
          </div>
          <div className="mt-4">
            {members.length === 0 ? (
              <p className="rounded-lg bg-secondary/60 p-4 text-xs text-muted-foreground">
                No owner has accepted an invitation yet. Once accepted, the owner profile appears
                here.
              </p>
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
          <div className="flex items-center gap-2">
            <MailPlus className="h-4 w-4 text-primary" />
            <h2 className="text-base font-semibold text-foreground">Owner Invitations</h2>
          </div>

          <form onSubmit={handleIssueOwnerInvite} className="mt-3 flex gap-2">
            <Input
              type="email"
              value={newOwnerEmail}
              onChange={(e) => setNewOwnerEmail(e.target.value)}
              placeholder="Issue new owner invite (email)..."
              required
            />
            <Button type="submit" size="sm" disabled={sendingInvite}>
              {sendingInvite ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send"}
            </Button>
          </form>

          <div className="mt-4 divide-y divide-border">
            {invitations.length === 0 ? (
              <p className="text-xs text-muted-foreground">No invitations recorded.</p>
            ) : (
              invitations.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-foreground">{inv.email}</p>
                    <p className="text-muted-foreground">
                      Role: {inv.role} · Expires {new Date(inv.expiresAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={inv.status} />
                    {inv.status === "pending" ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={revokingId === inv.id}
                        onClick={() => void handleRevokeInvitation(inv.id)}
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

      {/* Branches Table */}
      <section className="rounded-xl border border-border bg-card shadow-2xs">
        <div className="flex items-center gap-2 border-b border-border px-6 py-4">
          <Building2 className="h-4 w-4 text-primary" />
          <h2 className="text-base font-semibold text-foreground">Branches ({branches.length})</h2>
        </div>
        {branches.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Building2}
              title="No branches"
              description="No branch records exist for this restaurant."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/60 text-xs font-semibold text-muted-foreground uppercase">
                <tr>
                  <th className="px-6 py-3">Branch</th>
                  <th className="px-6 py-3">Coordinates</th>
                  <th className="px-6 py-3">Timezone</th>
                  <th className="px-6 py-3">Geofence</th>
                  <th className="px-6 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {branches.map((branch) => (
                  <tr key={branch.id}>
                    <td className="px-6 py-3.5">
                      <p className="font-semibold text-foreground">{branch.name}</p>
                      <p className="text-xs text-muted-foreground">{branch.address || "—"}</p>
                    </td>
                    <td className="px-6 py-3.5 font-mono text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-primary" />
                        {branch.latitude.toFixed(4)}, {branch.longitude.toFixed(4)}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-xs text-foreground">{branch.timezone}</td>
                    <td className="px-6 py-3.5 text-xs text-foreground">
                      {branch.geofenceRadiusM} m
                    </td>
                    <td className="px-6 py-3.5">
                      <StatusBadge status={branch.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Audit Activity Timeline */}
      <section className="rounded-xl border border-border bg-card p-6 shadow-2xs">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-primary" />
          <h2 className="text-base font-semibold text-foreground">Activity History</h2>
        </div>
        <div className="mt-4 divide-y divide-border">
          {activityHistory.length === 0 ? (
            <p className="text-xs text-muted-foreground">No audit history found.</p>
          ) : (
            activityHistory.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className="rounded bg-secondary px-2 py-0.5 font-mono font-medium text-foreground">
                    {log.action}
                  </span>
                  <span className="text-muted-foreground">
                    {log.actorName ? `by ${log.actorName}` : `entity: ${log.entityType}`}
                  </span>
                </div>
                <span className="text-muted-foreground">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
