import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  Copy,
  Edit2,
  KeyRound,
  Link2,
  Loader2,
  Plus,
  Power,
  Search,
  Table2,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  DashboardLoadingSkeleton,
  EmptyState,
  ErrorAlert,
  PageHeader,
} from "@/components/shared/page-states";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useViewerSession } from "@/lib/auth/client-auth";
import { getBranchesFn } from "@/modules/branches/branch.functions";
import {
  createStaffInvitationLinkFn,
  createStaffMemberFn,
  listRestaurantStaffFn,
  listStaffActivityLogsFn,
  listStaffInvitationsFn,
  removeStaffMemberFn,
  revokeStaffInvitationFn,
  updateStaffMemberFn,
} from "@/modules/staff/staff.functions";
import type { StaffRecordView } from "@/modules/staff/staff.types";
import type { StaffRole } from "@/types/domain";

export const Route = createFileRoute("/owner/staff")({
  head: () => ({
    meta: [{ title: "Staff & Kitchen Management — DineFlow" }],
  }),
  component: OwnerStaffScreen,
});

const STAFF_ROLE_LABELS: Record<StaffRole, string> = {
  waiter: "Waiter",
  floor_staff: "Floor Staff",
  kitchen_staff: "Kitchen Staff",
  kitchen_manager: "Kitchen Manager",
  cashier: "Cashier",
  restaurant_manager: "Restaurant Manager",
};

function OwnerStaffScreen() {
  const viewer = useViewerSession();
  const queryClient = useQueryClient();

  const membership = viewer.data?.memberships.find(
    (m) => m.role === "owner" || m.role === "manager",
  );
  const restaurantId = membership?.restaurantId ?? "";
  const isOwner = membership?.role === "owner";

  const [tab, setTab] = useState<"staff" | "invitations" | "activity">("staff");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"" | StaffRole>("");
  const [branchFilter, setBranchFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | "active" | "inactive">("");

  // Add Staff Dialog
  const [addOpen, setAddOpen] = useState(false);
  const [addFullName, setAddFullName] = useState("");
  const [addEmail, setAddEmail] = useState("");
  const [addRole, setAddRole] = useState<StaffRole>("waiter");
  const [addBranchId, setAddBranchId] = useState("");
  const [addTempPass, setAddTempPass] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [addBusy, setAddBusy] = useState(false);

  // Edit Staff Dialog
  const [editingStaff, setEditingStaff] = useState<StaffRecordView | null>(null);
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState<StaffRole>("waiter");
  const [editBranchId, setEditBranchId] = useState("");
  const [editBusy, setEditBusy] = useState(false);

  // Generate Invitation Link Dialog
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<StaffRole>("kitchen_staff");
  const [inviteBranchId, setInviteBranchId] = useState("");
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [generatedInviteUrl, setGeneratedInviteUrl] = useState<string | null>(null);

  const staffQuery = useQuery({
    queryKey: ["dineflow", "owner", "staff", restaurantId],
    queryFn: () => listRestaurantStaffFn({ data: { restaurantId } }),
    enabled: Boolean(restaurantId),
  });

  const branchesQuery = useQuery({
    queryKey: ["dineflow", "owner", "branches", restaurantId],
    queryFn: () => getBranchesFn({ data: { restaurantId } }),
    enabled: Boolean(restaurantId),
  });

  const invitationsQuery = useQuery({
    queryKey: ["dineflow", "owner", "staff-invitations", restaurantId],
    queryFn: () => listStaffInvitationsFn({ data: { restaurantId } }),
    enabled: Boolean(restaurantId) && tab === "invitations",
  });

  const activityQuery = useQuery({
    queryKey: ["dineflow", "owner", "staff-activity", restaurantId],
    queryFn: () => listStaffActivityLogsFn({ data: { restaurantId } }),
    enabled: Boolean(restaurantId) && tab === "activity",
  });

  const branches = useMemo(
    () => (branchesQuery.data?.ok ? branchesQuery.data.data : []),
    [branchesQuery.data],
  );
  const allStaff = useMemo(
    () => (staffQuery.data?.ok ? staffQuery.data.data : []),
    [staffQuery.data],
  );
  const effectiveAddBranchId = addBranchId || branches[0]?.id || "";
  const effectiveInviteBranchId = inviteBranchId || branches[0]?.id || "";

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allStaff.filter((s) => {
      if (roleFilter && s.staffRole !== roleFilter) return false;
      if (statusFilter && s.status !== statusFilter) return false;
      if (branchFilter && !s.branchIds.includes(branchFilter)) return false;
      if (q && !s.fullName.toLowerCase().includes(q) && !s.email.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [allStaff, search, roleFilter, statusFilter, branchFilter]);

  const handleCreateStaff = async () => {
    if (!restaurantId || addBusy) return;
    setAddError(null);
    if (!effectiveAddBranchId) {
      setAddError("Please create an active branch first.");
      return;
    }
    if (!addFullName.trim() || !addEmail.trim() || addTempPass.length < 8) {
      setAddError("Enter full name, valid email address, and a password of at least 8 characters.");
      return;
    }
    setAddBusy(true);
    try {
      const res = await createStaffMemberFn({
        data: {
          restaurantId,
          fullName: addFullName.trim(),
          email: addEmail.trim(),
          staffRole: addRole,
          branchIds: [effectiveAddBranchId],
          status: "active",
          temporaryPassword: addTempPass,
        },
      });
      if (!res.ok) {
        setAddError(res.error.message);
        toast.error(res.error.message);
        return;
      }
      toast.success(`Staff account created for ${res.data.fullName}.`);
      setAddOpen(false);
      setAddFullName("");
      setAddEmail("");
      setAddTempPass("");
      setAddError(null);
      await queryClient.invalidateQueries({ queryKey: ["dineflow", "owner", "staff", restaurantId] });
    } finally {
      setAddBusy(false);
    }
  };

  const handleGenerateInvite = async () => {
    if (!restaurantId || inviteBusy) return;
    setInviteError(null);
    if (!effectiveInviteBranchId) {
      setInviteError("Please create an active branch first.");
      return;
    }
    if (!inviteEmail.trim()) {
      setInviteError("Please enter a valid staff email address.");
      return;
    }
    setInviteBusy(true);
    try {
      const res = await createStaffInvitationLinkFn({
        data: {
          restaurantId,
          branchId: effectiveInviteBranchId,
          email: inviteEmail.trim(),
          staffRole: inviteRole,
        },
      });
      if (!res.ok) {
        setInviteError(res.error.message);
        toast.error(res.error.message);
        return;
      }
      setGeneratedInviteUrl(res.data.inviteUrl);
      toast.success("Secure single-use invitation link generated.");
      await queryClient.invalidateQueries({
        queryKey: ["dineflow", "owner", "staff-invitations", restaurantId],
      });
    } finally {
      setInviteBusy(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingStaff || !restaurantId || editBusy) return;
    setEditBusy(true);
    try {
      const res = await updateStaffMemberFn({
        data: {
          restaurantId,
          staffId: editingStaff.id,
          fullName: editName,
          staffRole: editRole,
          branchIds: editBranchId ? [editBranchId] : undefined,
        },
      });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success("Staff member updated.");
      setEditingStaff(null);
      await queryClient.invalidateQueries({ queryKey: ["dineflow", "owner", "staff", restaurantId] });
    } finally {
      setEditBusy(false);
    }
  };

  const handleToggleStatus = async (s: StaffRecordView) => {
    const nextStatus = s.status === "active" ? "inactive" : "active";
    const res = await updateStaffMemberFn({
      data: { restaurantId, staffId: s.id, status: nextStatus },
    });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`${s.fullName} is now ${nextStatus}.`);
    await queryClient.invalidateQueries({ queryKey: ["dineflow", "owner", "staff", restaurantId] });
  };

  const handleRemoveStaff = async (s: StaffRecordView) => {
    const res = await removeStaffMemberFn({ data: { restaurantId, staffId: s.id } });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`${s.fullName} removed from restaurant.`);
    await queryClient.invalidateQueries({ queryKey: ["dineflow", "owner", "staff", restaurantId] });
  };

  const handleRevokeInvite = async (invitationId: string) => {
    const res = await revokeStaffInvitationFn({ data: { restaurantId, invitationId } });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success("Invitation revoked.");
    await queryClient.invalidateQueries({
      queryKey: ["dineflow", "owner", "staff-invitations", restaurantId],
    });
  };

  if (viewer.isLoading || staffQuery.isLoading) return <DashboardLoadingSkeleton />;

  const invitations = invitationsQuery.data?.ok ? invitationsQuery.data.data : [];
  const logs = activityQuery.data?.ok ? activityQuery.data.data : [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workforce & Access Control"
        title="Staff & Kitchen Management"
        description="Provision waiters, cashiers, and kitchen staff, generate single-use kitchen invite links, and manage branch access."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/owner/table-assignments">
                <Table2 className="mr-1.5 h-4 w-4" />
                Assign Tables
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setInviteBranchId(branches[0]?.id ?? "");
                setInviteEmail("");
                setInviteRole("kitchen_staff");
                setGeneratedInviteUrl(null);
                setInviteOpen(true);
              }}
            >
              <Link2 className="mr-1.5 h-4 w-4" />
              Invite Kitchen / Staff
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setAddBranchId(branches[0]?.id ?? "");
                setAddOpen(true);
              }}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Add Staff Account
            </Button>
          </div>
        }
      />

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: "staff", label: `Staff Directory (${allStaff.length})` },
            { key: "invitations", label: "Invitation Links" },
            { key: "activity", label: "Staff Activity Logs" },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
              tab === t.key
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "staff" ? (
        <>
          <div className="grid gap-3 rounded-2xl border border-border bg-card p-4 shadow-2xs sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or email..."
                className="pl-9"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as "" | StaffRole)}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">All Roles</option>
              {Object.entries(STAFF_ROLE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>

            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">All Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "" | "active" | "inactive")}
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          {staffQuery.data && !staffQuery.data.ok ? (
            <ErrorAlert message={staffQuery.data.error.message} />
          ) : filteredStaff.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No staff members found"
              description="Add a waiter, cashier, or kitchen staff member or generate an invitation link."
            />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-2xs">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-secondary/40 font-semibold text-muted-foreground uppercase">
                  <tr>
                    <th className="px-4 py-3">Staff Member</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Branch Access</th>
                    <th className="px-4 py-3">Assigned Tables</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredStaff.map((s) => (
                    <tr key={s.id} className="hover:bg-secondary/20">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-foreground">{s.fullName}</p>
                        <p className="text-muted-foreground">{s.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="outline">{STAFF_ROLE_LABELS[s.staffRole]}</Badge>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {s.branchNames.join(", ") || "—"}
                      </td>
                      <td className="px-4 py-3">
                        {s.assignedTableNumbers.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {s.assignedTableNumbers.map((t) => (
                              <Badge key={t} variant="secondary" className="text-[11px]">
                                #{t}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={s.status} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setEditingStaff(s);
                              setEditName(s.fullName);
                              setEditRole(s.staffRole);
                              setEditBranchId(s.branchIds[0] ?? branches[0]?.id ?? "");
                            }}
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleToggleStatus(s)}
                            title={s.status === "active" ? "Deactivate" : "Activate"}
                          >
                            <Power className="h-3.5 w-3.5" />
                          </Button>
                          {isOwner ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="text-rose-600 hover:bg-rose-50"
                              onClick={() => void handleRemoveStaff(s)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : null}

      {tab === "invitations" ? (
        invitations.length === 0 ? (
          <EmptyState
            icon={Link2}
            title="No staff invitations yet"
            description="Generate a single-use invitation link for kitchen or floor staff."
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-2xs">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-secondary/40 font-semibold text-muted-foreground uppercase">
                <tr>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Branch</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Expires</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {invitations.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-4 py-3 font-medium">{inv.email}</td>
                    <td className="px-4 py-3">{STAFF_ROLE_LABELS[inv.staffRole]}</td>
                    <td className="px-4 py-3">{inv.branchName}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={inv.status} />
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {new Date(inv.expiresAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {inv.status === "pending" ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-rose-600"
                          onClick={() => void handleRevokeInvite(inv.id)}
                        >
                          <XCircle className="mr-1 h-3.5 w-3.5" />
                          Revoke
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}

      {tab === "activity" ? (
        logs.length === 0 ? (
          <EmptyState
            icon={Activity}
            title="No staff activity recorded"
            description="Staff creations, table assignments, and invitation events appear here."
          />
        ) : (
          <div className="space-y-2">
            {logs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-3 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold text-foreground">{log.action}</span>
                  <span className="ml-2 text-muted-foreground">
                    by {log.actorName ?? "Owner"} · {JSON.stringify(log.metadata)}
                  </span>
                </div>
                <span className="text-muted-foreground">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )
      ) : null}

      {/* Add Staff Account Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Create Staff Account</DialogTitle>
            <DialogDescription>
              Provision a staff login directly with a temporary password (required to change on
              first login).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            {addError ? <ErrorAlert message={addError} /> : null}
            <div className="space-y-1">
              <label className="font-semibold">Full Name *</label>
              <Input
                value={addFullName}
                onChange={(e) => setAddFullName(e.target.value)}
                placeholder="Ahmed Khan"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold">Email Address *</label>
              <Input
                type="email"
                value={addEmail}
                onChange={(e) => setAddEmail(e.target.value)}
                placeholder="ahmed@restaurant.com"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold">Role *</label>
                <select
                  value={addRole}
                  onChange={(e) => setAddRole(e.target.value as StaffRole)}
                  className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                >
                  {Object.entries(STAFF_ROLE_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Branch *</label>
                <select
                  value={effectiveAddBranchId}
                  onChange={(e) => setAddBranchId(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <label className="flex items-center gap-1 font-semibold">
                <KeyRound className="h-3.5 w-3.5 text-primary" />
                Temporary Password (min 8 chars) *
              </label>
              <Input
                type="password"
                value={addTempPass}
                onChange={(e) => setAddTempPass(e.target.value)}
                placeholder="Min. 8 characters"
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={addBusy} onClick={() => void handleCreateStaff()}>
              {addBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Create Staff
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Generate Kitchen / Staff Invitation Link Dialog */}
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Generate Kitchen / Staff Invitation Link</DialogTitle>
            <DialogDescription>
              Creates a single-use, branch-bound cryptographic invitation link (valid 72h).
            </DialogDescription>
          </DialogHeader>
          {generatedInviteUrl ? (
            <div className="space-y-3 py-2 text-xs">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
                Invitation link generated! Share this link securely with {inviteEmail}.
              </div>
              <div className="flex gap-2">
                <Input value={generatedInviteUrl} readOnly className="font-mono text-xs" />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    void navigator.clipboard.writeText(generatedInviteUrl);
                    toast.success("Copied invitation link.");
                  }}
                >
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3 py-2 text-xs">
              {inviteError ? <ErrorAlert message={inviteError} /> : null}
              <div className="space-y-1">
                <label className="font-semibold">Staff Email *</label>
                <Input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="chef@restaurant.com"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold">Role *</label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as StaffRole)}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                  >
                    <option value="kitchen_staff">Kitchen Staff</option>
                    <option value="kitchen_manager">Kitchen Manager</option>
                    <option value="waiter">Waiter</option>
                    <option value="floor_staff">Floor Staff</option>
                    <option value="cashier">Cashier</option>
                    <option value="restaurant_manager">Restaurant Manager</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-semibold">Branch *</label>
                  <select
                    value={effectiveInviteBranchId}
                    onChange={(e) => setInviteBranchId(e.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setInviteOpen(false)}>
              Close
            </Button>
            {!generatedInviteUrl ? (
              <Button
                type="button"
                disabled={inviteBusy}
                onClick={() => void handleGenerateInvite()}
              >
                {inviteBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Generate Link
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Staff Dialog */}
      <Dialog open={Boolean(editingStaff)} onOpenChange={(o) => (!o ? setEditingStaff(null) : undefined)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Staff · {editingStaff?.fullName}</DialogTitle>
            <DialogDescription>Update role and branch assignment.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            {addError ? <ErrorAlert message={addError} /> : null}
            <div className="space-y-1">
              <label className="font-semibold">Full Name</label>
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <label className="font-semibold">Role</label>
              <select
                value={editRole}
                onChange={(e) => setEditRole(e.target.value as StaffRole)}
                className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
              >
                {Object.entries(STAFF_ROLE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-semibold">Branch</label>
              <select
                value={editBranchId}
                onChange={(e) => setEditBranchId(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditingStaff(null)}>
              Cancel
            </Button>
            <Button type="button" disabled={editBusy} onClick={() => void handleSaveEdit()}>
              {editBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
