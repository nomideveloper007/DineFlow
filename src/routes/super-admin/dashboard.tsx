import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  Ban,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Plus,
  Store,
  Users,
} from "lucide-react";
import { formatCurrency } from "@/lib/validation/price";
import { Button } from "@/components/ui/button";
import {
  DashboardLoadingSkeleton,
  EmptyState,
  ErrorAlert,
  PageHeader,
  StatCard,
} from "@/components/shared/page-states";
import { StatusBadge } from "@/components/shared/status-badge";
import { getPlatformDashboardStatsFn } from "@/modules/platform-admin/platform-admin.functions";

export const Route = createFileRoute("/super-admin/dashboard")({
  head: () => ({
    meta: [{ title: "Super Admin Dashboard — DineFlow" }],
  }),
  component: SuperAdminDashboardScreen,
});

function SuperAdminDashboardScreen() {
  const statsQuery = useQuery({
    queryKey: ["dineflow", "super-admin", "dashboard"],
    queryFn: () => getPlatformDashboardStatsFn(),
  });

  if (statsQuery.isLoading) {
    return <DashboardLoadingSkeleton />;
  }

  if (!statsQuery.data?.ok) {
    return (
      <ErrorAlert
        title="Failed to load platform metrics"
        message={statsQuery.data?.error.message ?? "Unable to fetch dashboard data."}
        onRetry={() => void statsQuery.refetch()}
      />
    );
  }

  const stats = statsQuery.data.data;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Platform Super Admin"
        title="Platform Overview"
        description="Real-time tenant onboarding metrics, branch footprint, and immutable audit activity."
        actions={
          <>
            <Button asChild variant="outline">
              <Link to="/super-admin/restaurants">View All Restaurants</Link>
            </Button>
            <Button asChild>
              <Link to="/super-admin/restaurants/new">
                <Plus className="mr-1.5 h-4 w-4" />
                Create Restaurant
              </Link>
            </Button>
          </>
        }
      />

      {/* Primary KPI Grid — Real Database Aggregates */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Restaurants"
          value={stats.totalRestaurants}
          hint={`${stats.pendingRestaurants} pending · ${stats.inactiveRestaurants} inactive`}
          icon={Store}
        />
        <StatCard
          label="Active Restaurants"
          value={stats.activeRestaurants}
          hint="Operational tenant workspaces"
          icon={CheckCircle2}
          accentClassName="bg-emerald-50 text-emerald-600"
        />
        <StatCard
          label="Suspended Restaurants"
          value={stats.suspendedRestaurants}
          hint="Restricted from write operations"
          icon={Ban}
          accentClassName="bg-rose-50 text-rose-600"
        />
        <StatCard
          label="Total Branches"
          value={stats.totalBranches}
          hint="Configured across all tenants"
          icon={Building2}
        />
        <StatCard
          label="Monthly Recurring Revenue"
          value={formatCurrency(stats.monthlyRecurringRevenuePkr)}
          hint={`${stats.activeSubscriptions} active subscriptions`}
          icon={CreditCard}
          accentClassName="bg-blue-50 text-blue-600"
        />
        <StatCard
          label="Trial Restaurants"
          value={stats.trialSubscriptions}
          hint="Active trial workspaces"
          icon={Clock}
          accentClassName="bg-amber-50 text-amber-600"
        />
        <StatCard
          label="Expired / Past Due"
          value={stats.expiredSubscriptions + stats.pastDueSubscriptions}
          hint={`${stats.pastDueSubscriptions} past due · ${stats.expiredSubscriptions} expired/cancelled`}
          icon={Ban}
          accentClassName="bg-rose-50 text-rose-600"
        />
        <StatCard
          label="Pending Payment Reviews"
          value={stats.pendingPaymentVerifications}
          hint="Manual subscription proofs awaiting approval"
          icon={Activity}
        />
      </div>

      {/* Quick Actions */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Link
          to="/super-admin/restaurants/new"
          className="group flex items-center justify-between rounded-xl border border-border bg-card p-5 shadow-2xs transition-all hover:border-primary/40 hover:shadow-xs"
        >
          <div>
            <p className="text-sm font-semibold text-foreground">Onboard New Restaurant</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Create tenant, initial branch &amp; owner invitation
            </p>
          </div>
          <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
        </Link>

        <Link
          to="/super-admin/restaurants"
          className="group flex items-center justify-between rounded-xl border border-border bg-card p-5 shadow-2xs transition-all hover:border-primary/40 hover:shadow-xs"
        >
          <div>
            <p className="text-sm font-semibold text-foreground">Restaurant Directory</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Search tenants, manage status &amp; inspect owners
            </p>
          </div>
          <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
        </Link>

        <Link
          to="/super-admin/users"
          className="group flex items-center justify-between rounded-xl border border-border bg-card p-5 shadow-2xs transition-all hover:border-primary/40 hover:shadow-xs"
        >
          <div>
            <p className="text-sm font-semibold text-foreground">Platform Users</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Audit administrators and tenant memberships
            </p>
          </div>
          <Users className="h-4 w-4 text-muted-foreground group-hover:text-primary" />
        </Link>
      </div>

      {/* Recent Restaurants & Recent Audit Activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-card shadow-2xs">
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-foreground">Recent Restaurants</h2>
              <p className="text-xs text-muted-foreground">Latest provisioned tenant accounts</p>
            </div>
            <Link
              to="/super-admin/restaurants"
              className="text-xs font-semibold text-primary hover:underline"
            >
              View all
            </Link>
          </div>
          <div className="p-5">
            {stats.recentRestaurants.length === 0 ? (
              <EmptyState
                icon={Store}
                title="No restaurants onboarded yet"
                description="Provision your first restaurant tenant to generate an initial branch and owner invitation."
                action={
                  <Button asChild size="sm">
                    <Link to="/super-admin/restaurants/new">
                      <Plus className="mr-1.5 h-4 w-4" />
                      Create First Restaurant
                    </Link>
                  </Button>
                }
              />
            ) : (
              <div className="divide-y divide-border">
                {stats.recentRestaurants.map((restaurant) => (
                  <div
                    key={restaurant.id}
                    className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <Link
                        to="/super-admin/restaurants/$restaurantId"
                        params={{ restaurantId: restaurant.id }}
                        className="truncate text-sm font-semibold text-foreground hover:text-primary"
                      >
                        {restaurant.name}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">
                        /{restaurant.slug} · {restaurant.branchCount}{" "}
                        {restaurant.branchCount === 1 ? "branch" : "branches"}
                      </p>
                    </div>
                    <StatusBadge status={restaurant.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card shadow-2xs">
          <div className="border-b border-border px-5 py-4">
            <h2 className="text-base font-semibold text-foreground">Recent Audit Activity</h2>
            <p className="text-xs text-muted-foreground">
              Server-recorded security &amp; operational events
            </p>
          </div>
          <div className="p-5">
            {stats.recentActivity.length === 0 ? (
              <EmptyState
                icon={Activity}
                title="No audit events yet"
                description="Every restaurant creation, status change, branch update, and invitation action is recorded here."
              />
            ) : (
              <div className="divide-y divide-border">
                {stats.recentActivity.map((event) => (
                  <div key={event.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-secondary px-2 py-0.5 font-mono text-xs font-medium text-foreground">
                        {event.action}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {new Date(event.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {event.restaurantName ? (
                        <>
                          Tenant:{" "}
                          <strong className="text-foreground">{event.restaurantName}</strong>
                        </>
                      ) : (
                        "Platform-level event"
                      )}
                      {event.actorName ? ` · Actor: ${event.actorName}` : ""}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
