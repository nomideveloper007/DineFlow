import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  Building2,
  CheckCircle2,
  Mail,
  MapPin,
  QrCode,
  Settings,
  ShieldAlert,
  Users,
  Utensils,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DashboardLoadingSkeleton,
  EmptyState,
  ErrorAlert,
  PageHeader,
  StatCard,
} from "@/components/shared/page-states";
import { RoleBadge, StatusBadge } from "@/components/shared/status-badge";
import { getOwnerWorkspaceFn } from "@/modules/memberships/membership.functions";
import { getRestaurantTableOverviewFn } from "@/modules/tables/table.functions";

export const Route = createFileRoute("/owner/dashboard")({
  head: () => ({
    meta: [{ title: "Restaurant Dashboard — DineFlow" }],
  }),
  component: OwnerDashboardScreen,
});

function OwnerDashboardScreen() {
  const workspaceQuery = useQuery({
    queryKey: ["dineflow", "owner", "workspace"],
    queryFn: () => getOwnerWorkspaceFn({ data: {} }),
  });

  const restaurantId = workspaceQuery.data?.ok
    ? workspaceQuery.data.data.membership.restaurantId
    : "";

  const tableOverviewQuery = useQuery({
    queryKey: ["dineflow", "owner", "table-overview", restaurantId],
    queryFn: () => getRestaurantTableOverviewFn({ data: { restaurantId } }),
    enabled: Boolean(restaurantId),
  });

  if (workspaceQuery.isLoading) {
    return <DashboardLoadingSkeleton />;
  }

  if (!workspaceQuery.data?.ok) {
    return (
      <ErrorAlert
        title="Unable to load restaurant workspace"
        message={workspaceQuery.data?.error.message ?? "Could not fetch restaurant overview."}
        onRetry={() => void workspaceQuery.refetch()}
      />
    );
  }

  const workspace = workspaceQuery.data.data;
  const { restaurant } = workspace.membership;
  const tableOverview = tableOverviewQuery.data?.ok ? tableOverviewQuery.data.data : null;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={`Restaurant Workspace · /${restaurant.slug}`}
        title={restaurant.name}
        description="Manage branches, geofence configurations, manager invitations, and account settings."
        actions={
          <>
            <RoleBadge role={workspace.membership.role} />
            <StatusBadge status={restaurant.status} />
            <Button asChild size="sm">
              <Link to="/owner/branches">Manage Branches</Link>
            </Button>
          </>
        }
      />

      {/* KPI Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Branches"
          value={workspace.totalBranches}
          hint={`${workspace.inactiveBranches} inactive`}
          icon={Building2}
        />
        <StatCard
          label="Active Branches"
          value={workspace.activeBranches}
          hint="Live branch locations"
          icon={CheckCircle2}
          accentClassName="bg-emerald-50 text-emerald-600"
        />
        <StatCard
          label="Team Members"
          value={workspace.totalMembers}
          hint="Active owners & managers"
          icon={Users}
        />
        <StatCard
          label="Pending Invitations"
          value={workspace.pendingInvitations}
          hint="Awaiting acceptance"
          icon={Mail}
        />
      </div>

      {/* Table & QR Operations Overview — Real Database Aggregates */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Tables, QR Codes &amp; Guest Sessions
            </h2>
            <p className="text-xs text-muted-foreground">
              Live table inventory, active QR token coverage, and staff verification queue
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/owner/approvals">Review Approvals</Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/owner/tables">Manage Tables &amp; QR</Link>
            </Button>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Total Tables"
            value={tableOverview ? tableOverview.totalTables : "—"}
            hint={
              tableOverview
                ? `${tableOverview.activeTables} active · ${tableOverview.inactiveTables} inactive`
                : "Loading table counts..."
            }
            icon={Utensils}
          />
          <StatCard
            label="Active QR Codes"
            value={tableOverview ? tableOverview.tablesWithActiveQr : "—"}
            hint={
              tableOverview
                ? `${tableOverview.tablesWithoutQr} tables without QR`
                : "Loading QR coverage..."
            }
            icon={QrCode}
            accentClassName="bg-blue-50 text-blue-600"
          />
          <StatCard
            label="Active Guest Sessions"
            value={tableOverview ? tableOverview.activeGuestSessions : "—"}
            hint="Verified dining sessions"
            icon={CheckCircle2}
            accentClassName="bg-emerald-50 text-emerald-600"
          />
          <StatCard
            label="Pending Staff Approvals"
            value={tableOverview ? tableOverview.pendingStaffApprovals : "—"}
            hint="Flagged sessions awaiting review"
            icon={ShieldAlert}
            accentClassName={
              tableOverview && tableOverview.pendingStaffApprovals > 0
                ? "bg-amber-50 text-amber-600"
                : "bg-slate-100 text-slate-600"
            }
          />
        </div>
      </section>

      {/* Quick Entry Points */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Link
          to="/owner/branches"
          className="group flex items-center justify-between rounded-xl border border-border bg-card p-5 shadow-2xs transition-all hover:border-primary/40 hover:shadow-xs"
        >
          <div>
            <p className="text-sm font-semibold text-foreground">Branch Management</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Add locations, coordinates, timezones &amp; geofences
            </p>
          </div>
          <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
        </Link>

        <Link
          to="/owner/staff"
          className="group flex items-center justify-between rounded-xl border border-border bg-card p-5 shadow-2xs transition-all hover:border-primary/40 hover:shadow-xs"
        >
          <div>
            <p className="text-sm font-semibold text-foreground">Staff &amp; Managers</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Invite branch managers &amp; review team access
            </p>
          </div>
          <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
        </Link>

        <Link
          to="/owner/settings"
          className="group flex items-center justify-between rounded-xl border border-border bg-card p-5 shadow-2xs transition-all hover:border-primary/40 hover:shadow-xs"
        >
          <div>
            <p className="text-sm font-semibold text-foreground">Account Settings</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Update profile details &amp; inspect tenant metadata
            </p>
          </div>
          <Settings className="h-4 w-4 text-muted-foreground group-hover:text-primary" />
        </Link>
      </div>

      {/* Restaurant Profile & Branch Overview */}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-xl border border-border bg-card p-6 shadow-2xs">
          <h2 className="text-base font-semibold text-foreground">Restaurant Profile</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div>
              <dt className="text-xs font-medium text-muted-foreground uppercase">Name</dt>
              <dd className="mt-0.5 font-medium text-foreground">{restaurant.name}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground uppercase">Tenant Slug</dt>
              <dd className="mt-0.5 font-mono text-xs text-foreground">/{restaurant.slug}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground uppercase">Contact Email</dt>
              <dd className="mt-0.5 text-foreground">{restaurant.email}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground uppercase">Phone</dt>
              <dd className="mt-0.5 text-foreground">{restaurant.phone || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-muted-foreground uppercase">Address</dt>
              <dd className="mt-0.5 text-foreground">{restaurant.address || "—"}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-xl border border-border bg-card shadow-2xs lg:col-span-2">
          <div className="flex items-center justify-between border-b border-border px-6 py-4">
            <div>
              <h2 className="text-base font-semibold text-foreground">Branch Overview</h2>
              <p className="text-xs text-muted-foreground">Configured locations in your tenant</p>
            </div>
            <Link
              to="/owner/branches"
              className="text-xs font-semibold text-primary hover:underline"
            >
              Open Branch Manager
            </Link>
          </div>
          <div className="p-6">
            {workspace.recentBranches.length === 0 ? (
              <EmptyState
                icon={Building2}
                title="No branches configured"
                description="Add your first branch location with coordinates, timezone, and geofence radius."
                action={
                  <Button asChild size="sm">
                    <Link to="/owner/branches">Add Branch</Link>
                  </Button>
                }
              />
            ) : (
              <div className="divide-y divide-border">
                {workspace.recentBranches.map((branch) => (
                  <div
                    key={branch.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="text-sm font-semibold text-foreground">{branch.name}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>{branch.timezone}</span>
                        <span>·</span>
                        <span>{branch.geofenceRadiusM}m geofence</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 font-mono">
                          <MapPin className="h-3 w-3 text-primary" />
                          {branch.latitude.toFixed(4)}, {branch.longitude.toFixed(4)}
                        </span>
                      </p>
                    </div>
                    <StatusBadge status={branch.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Recent Tenant Audit Events */}
      <section className="rounded-xl border border-border bg-card p-6 shadow-2xs">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-primary" />
          <h2 className="text-base font-semibold text-foreground">Recent Activity</h2>
        </div>
        <div className="mt-4 divide-y divide-border">
          {workspace.recentActivity.length === 0 ? (
            <p className="text-xs text-muted-foreground">No recent activity recorded.</p>
          ) : (
            workspace.recentActivity.map((event) => (
              <div
                key={event.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
              >
                <span className="rounded bg-secondary px-2 py-0.5 font-mono font-medium text-foreground">
                  {event.action}
                </span>
                <span className="text-muted-foreground">
                  {new Date(event.createdAt).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
