import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, Loader2, Lock, Store, XCircle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { MenuSubnav } from "@/components/shared/menu-subnav";
import {
  DashboardLoadingSkeleton,
  EmptyState,
  ErrorAlert,
  PageHeader,
} from "@/components/shared/page-states";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useViewerSession } from "@/lib/auth/client-auth";
import { getBranchesFn } from "@/modules/branches/branch.functions";
import {
  listBranchMenuAvailabilityFn,
  setBranchMenuItemAvailabilityFn,
} from "@/modules/menu-availability/availability.functions";
import type { BranchMenuItemAvailabilityView } from "@/modules/menu-availability/availability.types";

export const Route = createFileRoute("/owner/menu/availability")({
  head: () => ({
    meta: [{ title: "Branch Menu Availability — DineFlow" }],
  }),
  component: BranchAvailabilityScreen,
});

function BranchAvailabilityScreen() {
  const viewer = useViewerSession();
  const queryClient = useQueryClient();
  const membership = viewer.data?.memberships.find(
    (m) => m.role === "owner" || m.role === "manager",
  );
  const restaurantId = membership?.restaurantId ?? "";
  const isRestaurantActive = membership?.restaurant.status === "active";

  const [selectedBranchId, setSelectedBranchId] = useState("");
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [savingItemId, setSavingItemId] = useState<string | null>(null);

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

  const availQuery = useQuery({
    queryKey: ["dineflow", "menu", "availability", selectedBranchId],
    queryFn: () => listBranchMenuAvailabilityFn({ data: { branchId: selectedBranchId } }),
    enabled: Boolean(selectedBranchId),
  });

  const handleToggle = async (item: BranchMenuItemAvailabilityView, nextAvailable: boolean) => {
    if (!selectedBranchId) return;
    setSavingItemId(item.menuItemId);
    const reason = reasons[item.menuItemId] ?? item.unavailableReason ?? "";
    const res = await setBranchMenuItemAvailabilityFn({
      data: {
        branchId: selectedBranchId,
        menuItemId: item.menuItemId,
        isAvailable: nextAvailable,
        ...(!nextAvailable && reason.trim() ? { unavailableReason: reason.trim() } : {}),
      },
    });
    setSavingItemId(null);

    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }

    toast.success(
      nextAvailable
        ? `"${item.itemName}" marked available at this branch.`
        : `"${item.itemName}" marked unavailable at this branch.`,
    );
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["dineflow", "menu", "availability", selectedBranchId],
      }),
      queryClient.invalidateQueries({ queryKey: ["dineflow", "menu", "dashboard"] }),
    ]);
  };

  const items = availQuery.data?.ok ? availQuery.data.data : [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Per-Branch Menu Control"
        title="Branch Item Availability"
        description="Toggle menu item availability per branch without duplicating your central menu. Deactivated restaurant-level items remain locked unavailable."
      />

      <MenuSubnav />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 shadow-2xs">
        <div className="flex items-center gap-3">
          <label htmlFor="avail-branch" className="text-sm font-medium text-foreground">
            Select Branch
          </label>
          <select
            id="avail-branch"
            value={selectedBranchId}
            onChange={(e) => setSelectedBranchId(e.target.value)}
            className="h-9 min-w-[220px] rounded-md border border-input bg-background px-3 text-sm"
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
        <span className="text-xs text-muted-foreground">
          <strong className="text-emerald-700">{items.filter((i) => i.isAvailable).length}</strong>{" "}
          available ·{" "}
          <strong className="text-rose-700">{items.filter((i) => !i.isAvailable).length}</strong>{" "}
          unavailable
        </span>
      </div>

      {availQuery.isLoading ? (
        <DashboardLoadingSkeleton />
      ) : availQuery.data && !availQuery.data.ok ? (
        <ErrorAlert
          title="Unable to load branch availability"
          message={availQuery.data.error.message}
          onRetry={() => void availQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Store}
          title="No menu items to configure"
          description="Create menu items in the Menu Items tab to manage their branch-level availability."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/50 text-xs font-semibold text-muted-foreground uppercase">
                <tr>
                  <th className="px-5 py-3">Item</th>
                  <th className="px-5 py-3">Effective Status</th>
                  <th className="px-5 py-3">Unavailable Reason</th>
                  <th className="px-5 py-3 text-right">Branch Toggle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((item) => {
                  const busy = savingItemId === item.menuItemId;
                  const locked = !item.restaurantItemActive;
                  return (
                    <tr key={item.menuItemId} className="hover:bg-secondary/20">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-foreground">{item.itemName}</p>
                        <p className="text-xs text-muted-foreground">{item.categoryName}</p>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <StatusBadge status={item.isAvailable ? "active" : "inactive"} />
                          {locked ? (
                            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                              <Lock className="h-3 w-3" />
                              Disabled globally
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        {locked ? (
                          <span className="text-xs text-muted-foreground">
                            {item.unavailableReason}
                          </span>
                        ) : (
                          <Input
                            placeholder="Optional reason (e.g. Sold out for today)"
                            value={reasons[item.menuItemId] ?? item.unavailableReason ?? ""}
                            onChange={(e) =>
                              setReasons((prev) => ({
                                ...prev,
                                [item.menuItemId]: e.target.value,
                              }))
                            }
                            className="h-8 max-w-xs text-xs"
                          />
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {item.isAvailable ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busy || locked || !isRestaurantActive}
                            onClick={() => void handleToggle(item, false)}
                            className="border-rose-200 text-rose-700 hover:bg-rose-50"
                          >
                            {busy ? (
                              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <XCircle className="mr-1.5 h-3.5 w-3.5" />
                            )}
                            Mark Unavailable
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            disabled={busy || locked || !isRestaurantActive}
                            onClick={() => void handleToggle(item, true)}
                            className="bg-emerald-600 text-white hover:bg-emerald-700"
                          >
                            {busy ? (
                              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                            )}
                            Mark Available
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
