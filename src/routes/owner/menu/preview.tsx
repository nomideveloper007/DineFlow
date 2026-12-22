import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { BookOpen, Clock, Eye } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { MenuSubnav } from "@/components/shared/menu-subnav";
import { DashboardLoadingSkeleton, EmptyState, PageHeader } from "@/components/shared/page-states";
import { useViewerSession } from "@/lib/auth/client-auth";
import { formatCurrency } from "@/lib/validation/price";
import { getBranchesFn } from "@/modules/branches/branch.functions";
import { listBranchMenuAvailabilityFn } from "@/modules/menu-availability/availability.functions";
import { listMenuCategoriesFn } from "@/modules/menu-categories/category.functions";
import { listMenuItemsFn } from "@/modules/menu-items/item.functions";
import { listModifierGroupsFn } from "@/modules/modifiers/modifier.functions";

export const Route = createFileRoute("/owner/menu/preview")({
  head: () => ({
    meta: [{ title: "Internal Menu Preview — DineFlow" }],
  }),
  component: MenuPreviewScreen,
});

function MenuPreviewScreen() {
  const viewer = useViewerSession();
  const membership = viewer.data?.memberships.find(
    (m) => m.role === "owner" || m.role === "manager" || m.role === "staff",
  );
  const restaurantId = membership?.restaurantId ?? "";
  const [selectedBranchId, setSelectedBranchId] = useState("");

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

  const categoriesQuery = useQuery({
    queryKey: ["dineflow", "menu", "categories", restaurantId, ""],
    queryFn: () => listMenuCategoriesFn({ data: { restaurantId } }),
    enabled: Boolean(restaurantId),
  });

  const itemsQuery = useQuery({
    queryKey: ["dineflow", "menu", "items", restaurantId, "", "", "active"],
    queryFn: () => listMenuItemsFn({ data: { restaurantId, statusFilter: "active" } }),
    enabled: Boolean(restaurantId),
  });

  const modifiersQuery = useQuery({
    queryKey: ["dineflow", "menu", "modifiers", restaurantId],
    queryFn: () => listModifierGroupsFn({ data: { restaurantId } }),
    enabled: Boolean(restaurantId),
  });

  const availQuery = useQuery({
    queryKey: ["dineflow", "menu", "availability", selectedBranchId],
    queryFn: () => listBranchMenuAvailabilityFn({ data: { branchId: selectedBranchId } }),
    enabled: Boolean(selectedBranchId),
  });

  const isLoading = categoriesQuery.isLoading || itemsQuery.isLoading || modifiersQuery.isLoading;

  const activeCategories = (categoriesQuery.data?.ok ? categoriesQuery.data.data : []).filter(
    (c) => c.isActive,
  );
  const activeItems = itemsQuery.data?.ok ? itemsQuery.data.data : [];
  const modifierMap = new Map(
    (modifiersQuery.data?.ok ? modifiersQuery.data.data : []).map((g) => [g.id, g]),
  );
  const availabilityMap = new Map(
    (availQuery.data?.ok ? availQuery.data.data : []).map((a) => [a.menuItemId, a]),
  );

  const activeBranch = branches.find((b) => b.id === selectedBranchId) ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Internal Preview Only"
        title="Customer Menu Preview"
        description="Preview how active categories, items, variants, dietary labels, and modifier groups will appear for a selected branch. Ordering and cart are disabled in Phase 3."
      />

      <MenuSubnav />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/50 px-4 py-3 text-xs text-blue-900">
        <div className="flex items-center gap-2 font-medium">
          <Eye className="h-4 w-4 text-primary" />
          Internal staff preview — not exposed to public customers yet.
        </div>
        {branches.length > 0 ? (
          <div className="flex items-center gap-2">
            <span className="font-semibold">Preview Branch:</span>
            <select
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              className="h-8 rounded-md border border-blue-200 bg-white px-2.5 text-xs text-foreground"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>

      {isLoading ? (
        <DashboardLoadingSkeleton />
      ) : activeCategories.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Nothing to preview yet"
          description="Activate at least one category and menu item to preview your restaurant menu."
        />
      ) : (
        <div className="mx-auto max-w-4xl space-y-8 rounded-2xl border border-border bg-card p-6 shadow-xs sm:p-8">
          <header className="border-b border-border pb-4 text-center">
            <h2 className="text-2xl font-bold text-foreground">
              {membership?.restaurant.name ?? "Restaurant Menu"}
            </h2>
            {activeBranch ? (
              <p className="mt-1 text-xs text-muted-foreground">{activeBranch.name}</p>
            ) : null}
          </header>

          {activeCategories.map((cat) => {
            const catItems = activeItems.filter((item) => {
              if (item.categoryId !== cat.id) return false;
              const avail = availabilityMap.get(item.id);
              return avail ? avail.isAvailable : true;
            });

            if (catItems.length === 0) return null;

            return (
              <section key={cat.id} className="space-y-4">
                <div>
                  <h3 className="text-lg font-bold text-foreground">{cat.name}</h3>
                  {cat.description ? (
                    <p className="text-xs text-muted-foreground">{cat.description}</p>
                  ) : null}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {catItems.map((item) => {
                    const activeVariants = item.variants.filter((v) => v.isActive && !v.archivedAt);
                    const groups = item.modifierGroupIds
                      .map((id) => modifierMap.get(id))
                      .filter((g): g is NonNullable<typeof g> => Boolean(g && g.isActive));

                    return (
                      <div
                        key={item.id}
                        className="flex gap-3.5 rounded-xl border border-border bg-background p-4"
                      >
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            loading="lazy"
                            className="h-20 w-20 shrink-0 rounded-lg object-cover"
                          />
                        ) : null}
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="font-semibold text-foreground">{item.name}</h4>
                            {item.pricingMode === "fixed" ? (
                              <span className="shrink-0 text-sm font-bold text-primary">
                                {formatCurrency(item.basePrice)}
                              </span>
                            ) : null}
                          </div>

                          {item.shortDescription ? (
                            <p className="text-xs text-muted-foreground">{item.shortDescription}</p>
                          ) : null}

                          {item.pricingMode === "variant" && activeVariants.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {activeVariants.map((v) => (
                                <span
                                  key={v.id}
                                  className="rounded-md border border-border bg-white px-2 py-0.5 text-[11px] font-medium text-foreground"
                                >
                                  {v.name}: {formatCurrency(v.price)}
                                </span>
                              ))}
                            </div>
                          ) : null}

                          {groups.length > 0 ? (
                            <p className="text-[11px] text-muted-foreground">
                              Customizations: {groups.map((g) => g.name).join(", ")}
                            </p>
                          ) : null}

                          <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {item.preparationTimeMinutes} min
                            </span>
                            {item.dietaryLabels.map((lbl) => (
                              <span
                                key={lbl}
                                className="rounded bg-secondary px-1.5 py-0.5 capitalize"
                              >
                                {lbl.replace(/_/g, " ")}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
