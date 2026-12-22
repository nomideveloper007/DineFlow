import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Archive, Loader2, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { useState } from "react";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useViewerSession } from "@/lib/auth/client-auth";
import { formatCurrency } from "@/lib/validation/price";
import {
  archiveModifierGroupFn,
  createModifierGroupFn,
  createModifierOptionFn,
  deleteModifierOptionFn,
  listModifierGroupsFn,
} from "@/modules/modifiers/modifier.functions";
import type { ModifierSelectionType } from "@/types/domain";

export const Route = createFileRoute("/owner/menu/modifiers")({
  head: () => ({
    meta: [{ title: "Modifier Groups — DineFlow" }],
  }),
  component: MenuModifiersScreen,
});

function MenuModifiersScreen() {
  const viewer = useViewerSession();
  const queryClient = useQueryClient();
  const membership = viewer.data?.memberships.find(
    (m) => m.role === "owner" || m.role === "manager",
  );
  const restaurantId = membership?.restaurantId ?? "";
  const isRestaurantActive = membership?.restaurant.status === "active";

  const [createOpen, setCreateOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [selectionType, setSelectionType] = useState<ModifierSelectionType>("multiple");
  const [minSelections, setMinSelections] = useState(0);
  const [maxSelections, setMaxSelections] = useState(3);
  const [isRequired, setIsRequired] = useState(false);
  const [savingGroup, setSavingGroup] = useState(false);
  const [groupError, setGroupError] = useState<string | null>(null);

  // Per-group inline option drafts
  const [optionDrafts, setOptionDrafts] = useState<Record<string, { name: string; price: string }>>(
    {},
  );

  const groupsQuery = useQuery({
    queryKey: ["dineflow", "menu", "modifiers", restaurantId],
    queryFn: () => listModifierGroupsFn({ data: { restaurantId } }),
    enabled: Boolean(restaurantId),
  });

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["dineflow", "menu", "modifiers"] }),
      queryClient.invalidateQueries({ queryKey: ["dineflow", "menu", "dashboard"] }),
    ]);
  };

  const handleCreateGroup = async () => {
    setGroupError(null);
    setSavingGroup(true);
    const res = await createModifierGroupFn({
      data: {
        restaurantId,
        name: groupName.trim(),
        selectionType,
        minSelections: isRequired ? Math.max(1, minSelections) : minSelections,
        maxSelections: selectionType === "single" ? 1 : maxSelections,
        isRequired,
        sortOrder: groups.length,
        isActive: true,
      },
    });
    setSavingGroup(false);
    if (!res.ok) {
      setGroupError(res.error.message);
      return;
    }
    toast.success(`Modifier group "${groupName}" created.`);
    setCreateOpen(false);
    setGroupName("");
    await invalidate();
  };

  const handleAddOption = async (groupId: string) => {
    const draft = optionDrafts[groupId];
    if (!draft?.name.trim()) return;
    const res = await createModifierOptionFn({
      data: {
        modifierGroupId: groupId,
        name: draft.name.trim(),
        additionalPrice: Number(draft.price || "0"),
        isActive: true,
        sortOrder: 0,
      },
    });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    setOptionDrafts((prev) => ({ ...prev, [groupId]: { name: "", price: "0.00" } }));
    toast.success(`Option "${res.data.name}" added.`);
    await invalidate();
  };

  const handleDeleteOption = async (optionId: string) => {
    const res = await deleteModifierOptionFn({ data: { optionId } });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success("Modifier option removed.");
    await invalidate();
  };

  const handleArchiveGroup = async (groupId: string) => {
    const res = await archiveModifierGroupFn({ data: { groupId } });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success("Modifier group archived.");
    await invalidate();
  };

  const groups = groupsQuery.data?.ok ? groupsQuery.data.data : [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Add-Ons & Customizations"
        title="Modifier Groups & Options"
        description="Configure reusable add-on groups (e.g., Extra Toppings, Crust Type, Milk Choice) and attach them to menu items."
        actions={
          <Button
            type="button"
            disabled={!isRestaurantActive}
            onClick={() => {
              setGroupError(null);
              setCreateOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Add Modifier Group
          </Button>
        }
      />

      <MenuSubnav />

      {groupsQuery.isLoading ? (
        <DashboardLoadingSkeleton />
      ) : groupsQuery.data && !groupsQuery.data.ok ? (
        <ErrorAlert
          title="Unable to load modifier groups"
          message={groupsQuery.data.error.message}
          onRetry={() => void groupsQuery.refetch()}
        />
      ) : groups.length === 0 ? (
        <EmptyState
          icon={SlidersHorizontal}
          title="No modifier groups configured"
          description="Create groups like Extra Cheese, Sugar Level, or Crust Type to allow menu item customizations."
          action={
            <Button
              type="button"
              onClick={() => setCreateOpen(true)}
              disabled={!isRestaurantActive}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Create First Modifier Group
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {groups.map((group) => {
            const draft = optionDrafts[group.id] ?? { name: "", price: "0.00" };
            return (
              <section
                key={group.id}
                className="rounded-xl border border-border bg-card p-5 shadow-2xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-foreground">{group.name}</h3>
                      <StatusBadge status={group.isActive ? "active" : "inactive"} />
                      <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 capitalize">
                        {group.selectionType} select · {group.minSelections}–{group.maxSelections}
                      </span>
                      {group.isRequired ? (
                        <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                          Required
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Linked to {group.assignedItemCount} menu item(s) · {group.options.length}{" "}
                      option(s)
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={!isRestaurantActive}
                    onClick={() => void handleArchiveGroup(group.id)}
                  >
                    <Archive className="mr-1 h-3.5 w-3.5 text-rose-600" />
                    Archive
                  </Button>
                </div>

                {/* Options List */}
                <div className="mt-4 divide-y divide-border rounded-lg border border-border">
                  {group.options.length === 0 ? (
                    <p className="p-3 text-xs text-muted-foreground">
                      No options added yet. Add options below.
                    </p>
                  ) : (
                    group.options.map((opt) => (
                      <div
                        key={opt.id}
                        className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-foreground">{opt.name}</span>
                          {!opt.isActive ? <StatusBadge status="inactive" /> : null}
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-semibold text-foreground">
                            +{formatCurrency(opt.additionalPrice)}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={!isRestaurantActive}
                            onClick={() => void handleDeleteOption(opt.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Add Option Inline Row */}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Input
                    placeholder="New option name (e.g. Extra Cheese)"
                    value={draft.name}
                    onChange={(e) =>
                      setOptionDrafts((prev) => ({
                        ...prev,
                        [group.id]: { ...draft, name: e.target.value },
                      }))
                    }
                    className="h-8 max-w-xs text-xs"
                  />
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Extra price"
                    value={draft.price}
                    onChange={(e) =>
                      setOptionDrafts((prev) => ({
                        ...prev,
                        [group.id]: { ...draft, price: e.target.value },
                      }))
                    }
                    className="h-8 w-28 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!isRestaurantActive || !draft.name.trim()}
                    onClick={() => void handleAddOption(group.id)}
                  >
                    <Plus className="mr-1 h-3.5 w-3.5" />
                    Add Option
                  </Button>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Create Modifier Group Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Create Modifier Group</DialogTitle>
            <DialogDescription>
              Define selection type and minimum/maximum bounds for this customization group.
            </DialogDescription>
          </DialogHeader>

          {groupError ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {groupError}
            </div>
          ) : null}

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Group Name *</label>
              <Input
                placeholder="e.g. Extra Toppings"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Selection Type</label>
              <select
                value={selectionType}
                onChange={(e) => {
                  const next = e.target.value as ModifierSelectionType;
                  setSelectionType(next);
                  if (next === "single") setMaxSelections(1);
                }}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="single">Single Selection (max 1)</option>
                <option value="multiple">Multiple Selection</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Min Selections</label>
                <Input
                  type="number"
                  min={0}
                  max={50}
                  value={minSelections}
                  onChange={(e) => setMinSelections(Number(e.target.value) || 0)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Max Selections</label>
                <Input
                  type="number"
                  min={1}
                  max={50}
                  disabled={selectionType === "single"}
                  value={selectionType === "single" ? 1 : maxSelections}
                  onChange={(e) => setMaxSelections(Number(e.target.value) || 1)}
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border px-3 py-2.5 text-xs">
              <span className="font-semibold text-foreground">Required Selection</span>
              <input
                type="checkbox"
                checked={isRequired}
                onChange={(e) => {
                  setIsRequired(e.target.checked);
                  if (e.target.checked && minSelections < 1) setMinSelections(1);
                }}
                className="h-4 w-4 accent-primary"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                disabled={savingGroup || !groupName.trim()}
                onClick={() => void handleCreateGroup()}
              >
                {savingGroup ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
                Create Group
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
