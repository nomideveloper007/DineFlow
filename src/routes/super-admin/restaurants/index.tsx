import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, Plus, Search, Store } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorAlert, PageHeader } from "@/components/shared/page-states";
import { StatusBadge } from "@/components/shared/status-badge";
import { getRestaurantsFn } from "@/modules/restaurants/restaurant.functions";

export const Route = createFileRoute("/super-admin/restaurants/")({
  head: () => ({
    meta: [{ title: "Restaurant Management — DineFlow" }],
  }),
  component: RestaurantManagementScreen,
});

const STATUS_FILTERS = ["all", "active", "pending", "suspended", "inactive"] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number];

function RestaurantManagementScreen() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const restaurantsQuery = useQuery({
    queryKey: ["dineflow", "super-admin", "restaurants", search.trim(), statusFilter],
    queryFn: () =>
      getRestaurantsFn({
        data: {
          ...(search.trim() ? { search: search.trim() } : {}),
          status: statusFilter,
        },
      }),
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Tenant Directory"
        title="Restaurant Management"
        description="Provision new restaurants, monitor owner invitation acceptance, and manage tenant operating status."
        actions={
          <Button asChild>
            <Link to="/super-admin/restaurants/new">
              <Plus className="mr-1.5 h-4 w-4" />
              Create Restaurant
            </Link>
          </Button>
        }
      />

      {/* Search & Status Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, slug, or email..."
            aria-label="Search restaurants"
            className="pl-9"
          />
        </div>

        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filter by status"
        >
          {STATUS_FILTERS.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                statusFilter === status
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Results Table */}
      {restaurantsQuery.isLoading ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          Loading restaurants...
        </div>
      ) : !restaurantsQuery.data?.ok ? (
        <ErrorAlert
          title="Unable to load restaurants"
          message={restaurantsQuery.data?.error.message ?? "Failed to query tenant list."}
          onRetry={() => void restaurantsQuery.refetch()}
        />
      ) : restaurantsQuery.data.data.length === 0 ? (
        <EmptyState
          icon={Store}
          title={
            search.trim() || statusFilter !== "all"
              ? "No matching restaurants"
              : "No restaurants provisioned yet"
          }
          description={
            search.trim() || statusFilter !== "all"
              ? "Try adjusting your search query or status filter."
              : "Onboard your first restaurant to create its initial branch and send a secure owner invitation."
          }
          action={
            <Button asChild>
              <Link to="/super-admin/restaurants/new">
                <Plus className="mr-1.5 h-4 w-4" />
                Create Restaurant
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/70 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                <tr>
                  <th className="px-5 py-3.5">Restaurant</th>
                  <th className="px-5 py-3.5">Owner Status</th>
                  <th className="px-5 py-3.5">Branches</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Created</th>
                  <th className="px-5 py-3.5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {restaurantsQuery.data.data.map((item) => (
                  <tr key={item.id} className="transition-colors hover:bg-secondary/40">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-foreground">{item.name}</p>
                      <p className="text-xs text-muted-foreground">
                        /{item.slug} · {item.email}
                      </p>
                    </td>
                    <td className="px-5 py-4">
                      {item.ownerSummary.hasActiveOwner ? (
                        <div>
                          <p className="text-xs font-semibold text-emerald-700">
                            {item.ownerSummary.ownerName}
                          </p>
                          <p className="text-[11px] text-muted-foreground">Active Owner</p>
                        </div>
                      ) : item.ownerSummary.pendingOwnerEmail ? (
                        <div>
                          <p className="text-xs font-medium text-amber-700">
                            Invite pending: {item.ownerSummary.pendingOwnerEmail}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            Awaiting owner acceptance
                          </p>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">No active owner</span>
                      )}
                    </td>
                    <td className="px-5 py-4 font-medium text-foreground">{item.branchCount}</td>
                    <td className="px-5 py-4">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="px-5 py-4 text-xs text-muted-foreground">
                      {new Date(item.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <Button asChild variant="ghost" size="sm">
                        <Link
                          to="/super-admin/restaurants/$restaurantId"
                          params={{ restaurantId: item.id }}
                        >
                          Manage
                          <ChevronRight className="ml-1 h-4 w-4" />
                        </Link>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
