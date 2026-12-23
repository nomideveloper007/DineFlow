import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Check, Loader2, Table2, Unlink, UserCheck, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  DashboardLoadingSkeleton,
  EmptyState,
  ErrorAlert,
  PageHeader,
} from "@/components/shared/page-states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useViewerSession } from "@/lib/auth/client-auth";
import { getBranchesFn } from "@/modules/branches/branch.functions";
import {
  assignTablesToStaffFn,
  getTableAssignmentsOverviewFn,
  unassignTableFromStaffFn,
} from "@/modules/staff/staff.functions";

export const Route = createFileRoute("/owner/table-assignments")({
  head: () => ({
    meta: [{ title: "Table Assignments — DineFlow" }],
  }),
  component: TableAssignmentsScreen,
});

function TableAssignmentsScreen() {
  const viewer = useViewerSession();
  const queryClient = useQueryClient();

  const membership = viewer.data?.memberships.find(
    (m) => m.role === "owner" || m.role === "manager",
  );
  const restaurantId = membership?.restaurantId ?? "";

  const [branchId, setBranchId] = useState("");
  const [selectedStaffId, setSelectedStaffId] = useState("");
  const [selectedTableIds, setSelectedTableIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const branchesQuery = useQuery({
    queryKey: ["dineflow", "owner", "branches", restaurantId],
    queryFn: () => getBranchesFn({ data: { restaurantId } }),
    enabled: Boolean(restaurantId),
  });

  const branches = branchesQuery.data?.ok ? branchesQuery.data.data : [];
  const activeBranchId = branchId || branches[0]?.id || "";

  useEffect(() => {
    if (!branchId && branches[0]?.id) {
      setBranchId(branches[0].id);
    }
  }, [branchId, branches]);

  const overviewQuery = useQuery({
    queryKey: ["dineflow", "owner", "table-assignments", restaurantId, activeBranchId],
    queryFn: () =>
      getTableAssignmentsOverviewFn({
        data: { restaurantId, branchId: activeBranchId || null },
      }),
    enabled: Boolean(restaurantId && activeBranchId),
  });

  const waiters = (overviewQuery.data?.ok ? overviewQuery.data.data.waiters : []).filter((w) =>
    activeBranchId ? w.branchIds.includes(activeBranchId) : true,
  );
  const tables = overviewQuery.data?.ok ? overviewQuery.data.data.tables : [];

  const toggleTable = (tableId: string) => {
    setSelectedTableIds((prev) =>
      prev.includes(tableId) ? prev.filter((id) => id !== tableId) : [...prev, tableId],
    );
  };

  const handleAssign = async () => {
    if (!selectedStaffId || selectedTableIds.length === 0 || !activeBranchId || saving) return;
    setSaving(true);
    try {
      const res = await assignTablesToStaffFn({
        data: {
          restaurantId,
          branchId: activeBranchId,
          staffId: selectedStaffId,
          tableIds: selectedTableIds,
        },
      });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success(`Assigned ${res.data.assignedCount} table(s).`);
      setSelectedTableIds([]);
      await queryClient.invalidateQueries({
        queryKey: ["dineflow", "owner", "table-assignments", restaurantId],
      });
    } finally {
      setSaving(false);
    }
  };

  const handleUnassign = async (tableId: string) => {
    const res = await unassignTableFromStaffFn({ data: { restaurantId, tableId } });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success("Table unassigned.");
    await queryClient.invalidateQueries({
      queryKey: ["dineflow", "owner", "table-assignments", restaurantId],
    });
  };

  if (viewer.isLoading || branchesQuery.isLoading || overviewQuery.isLoading) {
    return <DashboardLoadingSkeleton />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Floor Operations"
        title="Waiter & Table Assignments"
        description="Assign or reassign branch tables to active waiters and floor staff."
        actions={
          branches.length > 0 ? (
            <select
              value={activeBranchId}
              onChange={(e) => {
                setBranchId(e.target.value);
                setSelectedStaffId("");
                setSelectedTableIds([]);
              }}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          ) : null
        }
      />

      {overviewQuery.data && !overviewQuery.data.ok ? (
        <ErrorAlert message={overviewQuery.data.error.message} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Left: Waiters / Floor Staff */}
          <div className="space-y-3 rounded-2xl border border-border bg-card p-5 shadow-2xs">
            <div className="flex items-center gap-2 text-sm font-bold text-foreground">
              <Users className="h-4 w-4 text-primary" />
              1. Select Waiter / Staff
            </div>
            {waiters.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No active floor staff"
                description="Add an active waiter or floor staff member for this branch first."
              />
            ) : (
              <div className="space-y-2">
                {waiters.map((w) => {
                  const selected = selectedStaffId === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setSelectedStaffId(w.id)}
                      className={`flex w-full items-center justify-between rounded-xl border p-3 text-left text-xs transition-colors ${
                        selected
                          ? "border-primary bg-primary/5 ring-1 ring-primary/25"
                          : "border-border bg-card hover:bg-secondary/40"
                      }`}
                    >
                      <div>
                        <p className="font-semibold text-foreground">{w.fullName}</p>
                        <p className="text-muted-foreground capitalize">
                          {w.staffRole.replace("_", " ")} · {w.assignedTableNumbers.length} tables
                        </p>
                      </div>
                      {selected ? <UserCheck className="h-4 w-4 text-primary" /> : null}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Branch Tables */}
          <div className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-2xs lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                <Table2 className="h-4 w-4 text-primary" />
                2. Select Tables to Assign ({selectedTableIds.length} selected)
              </div>
              <Button
                type="button"
                size="sm"
                disabled={!selectedStaffId || selectedTableIds.length === 0 || saving}
                onClick={() => void handleAssign()}
              >
                {saving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                Assign Selected Tables
              </Button>
            </div>

            {tables.length === 0 ? (
              <EmptyState
                icon={Table2}
                title="No tables in this branch"
                description="Create tables in Tables & QR first."
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {tables.map((t) => {
                  const checked = selectedTableIds.includes(t.tableId);
                  return (
                    <div
                      key={t.tableId}
                      className={`rounded-xl border p-3.5 transition-colors ${
                        checked
                          ? "border-primary bg-primary/5"
                          : "border-border bg-card"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => toggleTable(t.tableId)}
                          className="flex flex-1 items-start gap-2.5 text-left"
                        >
                          <span
                            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                              checked
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-muted-foreground/40"
                            }`}
                          >
                            {checked ? <Check className="h-3 w-3" /> : null}
                          </span>
                          <div>
                            <p className="text-sm font-semibold text-foreground">
                              {t.displayName} (#{t.tableNumber})
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Capacity: {t.capacity}
                            </p>
                          </div>
                        </button>

                        {t.assignedStaffName ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 px-2 text-xs text-rose-600"
                            onClick={() => void handleUnassign(t.tableId)}
                          >
                            <Unlink className="mr-1 h-3 w-3" />
                            Unassign
                          </Button>
                        ) : null}
                      </div>

                      <div className="mt-2.5">
                        {t.assignedStaffName ? (
                          <Badge variant="default" className="text-[11px]">
                            Assigned to {t.assignedStaffName}
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="text-[11px]">
                            Unassigned
                          </Badge>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
