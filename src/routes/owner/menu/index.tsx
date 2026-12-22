import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  FolderTree,
  Layers,
  SlidersHorizontal,
  Store,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { MenuSubnav } from "@/components/shared/menu-subnav";
import {
  DashboardLoadingSkeleton,
  ErrorAlert,
  PageHeader,
  StatCard,
} from "@/components/shared/page-states";
import { Button } from "@/components/ui/button";
import { useViewerSession } from "@/lib/auth/client-auth";
import { getBranchesFn } from "@/modules/branches/branch.functions";
import { getMenuDashboardStatsFn } from "@/modules/menu-items/item.functions";

export const Route = createFileRoute("/owner/menu/")({
  head: () => ({
    meta: [{ title: "Menu Dashboard — DineFlow" }],
  }),
  component: MenuDashboardScreen,
});

function MenuDashboardScreen() {
  const viewer = useViewerSession();
  const membership = viewer.data?.memberships.find(
    (m) => m.role === "owner" || m.role === "manager",
  );
  const restaurantId = membership?.restaurantId ?? "";

  const [selectedBranchId, setSelectedBranchId] = useState<string>("");

  const branchesQuery = useQuery({
    queryKey: ["dineflow", "owner", "branches", restaurantId],
    queryFn: () => getBranchesFn({ data: { restaurantId } }),
    enabled: Boolean(restaurantId),
  });

  const branches = useMemo(
    () => (branchesQuery.data?.ok ? branchesQuery.data.data : []),
    [branchesQuery.data],
  );

  useEffect(() => {
    if (!selectedBranchId && branches[0]) {
      setSelectedBranchId(branches[0].id);
    }
  }, [branches, selectedBranchId]);

  const statsQuery = useQuery({
    queryKey: ["dineflow", "menu", "dashboard", restaurantId, selectedBranchId],
    queryFn: () =>
      getMenuDashboardStatsFn({
        data: {
          restaurantId,
          ...(selectedBranchId ? { branchId: selectedBranchId } : {}),
        },
      }),
    enabled: Boolean(restaurantId),
  });

  if (statsQuery.isLoading) {
    return (
      <div className="space-y-6">
        <MenuSubnav />
        <DashboardLoadingSkeleton />
      </div>
    );
  }

  if (statsQuery.data && !statsQuery.data.ok) {
    return (
      <div className="space-y-6">
        <MenuSubnav />
        <ErrorAlert
          title="Unable to load menu metrics"
          message={statsQuery.data.error.message}
          onRetry={() => void statsQuery.refetch()}
        />
      </div>
    );
  }

  const stats = statsQuery.data?.ok ? statsQuery.data.data : null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Central Restaurant Menu"
        title="Menu Management Dashboard"
        description="Maintain one central menu for your restaurant and configure variants, modifiers, and branch-level availability."
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link to="/owner/menu/preview">
                <Eye className="mr-1.5 h-4 w-4" />
                Internal Preview
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/owner/menu/items">Manage Items</Link>
            </Button>
          </>
        }
      />

      <MenuSubnav />

      {/* Branch selector for branch-specific unavailable count */}
      {branches.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-2xs">
          <div className="flex items-center gap-3">
            <label htmlFor="menu-branch-filter" className="text-xs font-semibold text-foreground">
              Branch Availability Context
            </label>
            <select
              id="menu-branch-filter"
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <span className="text-xs text-muted-foreground">
            All metrics reflect live PostgreSQL counts for your tenant
          </span>
        </div>
      ) : null}

      {/* Real Database Menu Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Total Categories"
          value={stats?.totalCategories ?? 0}
          hint={`${stats?.activeCategories ?? 0} active categories`}
          icon={FolderTree}
        />
        <StatCard
          label="Total Menu Items"
          value={stats?.totalItems ?? 0}
          hint={`${stats?.archivedItems ?? 0} archived`}
          icon={BookOpen}
        />
        <StatCard
          label="Active Items"
          value={stats?.activeItems ?? 0}
          hint="Publishable across branches"
          icon={CheckCircle2}
          accentClassName="bg-emerald-50 text-emerald-600"
        />
        <StatCard
          label="Inactive Items"
          value={stats?.inactiveItems ?? 0}
          hint="Hidden from all branches"
          icon={XCircle}
          accentClassName="bg-slate-100 text-slate-600"
        />
        <StatCard
          label="Items With Variants"
          value={stats?.itemsWithVariants ?? 0}
          hint={`${stats?.totalModifierGroups ?? 0} modifier groups configured`}
          icon={Layers}
          accentClassName="bg-blue-50 text-blue-600"
        />
        <StatCard
          label="Unavailable at Branch"
          value={stats?.unavailableAtSelectedBranch ?? 0}
          hint="Inactive globally or disabled at selected branch"
          icon={Store}
          accentClassName="bg-amber-50 text-amber-600"
        />
      </div>

      {/* Quick Navigation Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            title: "Categories",
            desc: "Organize menu sections, sort order & archival",
            to: "/owner/menu/categories",
            icon: FolderTree,
          },
          {
            title: "Menu Items & Variants",
            desc: "Fixed & variant pricing, images, dietary tags",
            to: "/owner/menu/items",
            icon: BookOpen,
          },
          {
            title: "Modifier Groups",
            desc: "Add-ons, selection bounds & extra pricing",
            to: "/owner/menu/modifiers",
            icon: SlidersHorizontal,
          },
          {
            title: "Branch Availability",
            desc: "Toggle item availability per branch location",
            to: "/owner/menu/availability",
            icon: Store,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.to}
              to={card.to}
              className="group flex flex-col justify-between rounded-xl border border-border bg-card p-5 shadow-2xs transition-all hover:border-primary/40 hover:shadow-xs"
            >
              <div>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-primary">
                  <Icon className="h-4 w-4" />
                </div>
                <p className="mt-3 text-sm font-semibold text-foreground">{card.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">{card.desc}</p>
              </div>
              <div className="mt-4 inline-flex items-center text-xs font-semibold text-primary">
                Open
                <ArrowRight className="ml-1 h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
