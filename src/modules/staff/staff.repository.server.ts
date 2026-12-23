import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import { ConflictError, NotFoundError } from "@/lib/errors/app-error";
import type { MembershipStatus, RestaurantRole, StaffRole } from "@/types/domain";
import { mapStaffRoleToMembershipRole } from "./staff-permissions";
import type {
  StaffActivityLogView,
  StaffInvitationView,
  StaffRecordView,
  TableAssignmentSlotView,
  WaiterOrderSummaryView,
} from "./staff.types";

export interface StaffRepository {
  findAuthUserByEmail(email: string): Promise<{ id: string; email: string } | null>;
  createAuthUserWithTempPassword(input: {
    email: string;
    password: string;
    fullName: string;
    mustChangePassword: boolean;
  }): Promise<{ id: string; email: string }>;
  listStaff(restaurantId: string): Promise<StaffRecordView[]>;
  findStaffById(restaurantId: string, staffId: string): Promise<StaffRecordView | null>;
  findStaffByUserId(restaurantId: string, userId: string): Promise<StaffRecordView | null>;
  listUserStaffMemberships(userId: string): Promise<
    {
      staff: StaffRecordView;
      restaurantName: string;
      restaurantSlug: string;
      restaurantStatus: string;
    }[]
  >;
  upsertStaffAndMembership(input: {
    restaurantId: string;
    userId: string;
    fullName: string;
    email: string;
    staffRole: StaffRole;
    status: MembershipStatus;
    mustChangePassword: boolean;
    branchIds: string[];
    actorId: string;
  }): Promise<StaffRecordView>;
  updateStaffAndMembership(input: {
    restaurantId: string;
    staffId: string;
    fullName?: string | undefined;
    staffRole?: StaffRole | undefined;
    status?: MembershipStatus | undefined;
    branchIds?: string[] | undefined;
  }): Promise<StaffRecordView>;
  removeStaffAndMembership(restaurantId: string, staffId: string): Promise<void>;
  getBranchesForRestaurant(
    restaurantId: string,
  ): Promise<{ id: string; name: string; status: string }[]>;
  getTablesWithAssignments(
    restaurantId: string,
    branchId?: string | null,
  ): Promise<TableAssignmentSlotView[]>;
  assignTables(input: {
    restaurantId: string;
    branchId: string;
    staffId: string;
    tableIds: string[];
    assignedBy: string;
  }): Promise<void>;
  unassignTable(restaurantId: string, tableId: string): Promise<void>;
  unassignAllTablesForStaff(restaurantId: string, staffId: string): Promise<void>;
  createStaffInvitation(input: {
    restaurantId: string;
    branchId: string;
    email: string;
    staffRole: StaffRole;
    tokenHash: string;
    expiresAt: string;
    createdBy: string;
  }): Promise<StaffInvitationView>;
  findInvitationByTokenHash(tokenHash: string): Promise<{
    id: string;
    restaurantId: string;
    restaurantName: string;
    branchId: string;
    branchName: string;
    email: string;
    staffRole: StaffRole;
    expiresAt: string;
    acceptedAt: string | null;
    revokedAt: string | null;
  } | null>;
  markInvitationAccepted(invitationId: string): Promise<boolean>;
  revokeInvitation(restaurantId: string, invitationId: string): Promise<void>;
  listInvitations(restaurantId: string): Promise<StaffInvitationView[]>;
  listStaffActivityLogs(restaurantId: string): Promise<StaffActivityLogView[]>;
  recordStaffActivity(input: {
    restaurantId: string;
    branchId?: string | null | undefined;
    staffId?: string | null | undefined;
    actorId: string;
    action: string;
    entityType: string;
    entityId?: string | null | undefined;
    metadata?: Record<string, unknown> | undefined;
  }): Promise<void>;
  listActiveOrdersForTables(
    restaurantId: string,
    tableIds: string[],
  ): Promise<WaiterOrderSummaryView[]>;
}

async function hydrateStaffRows(
  restaurantId: string,
  rows: {
    id: string;
    restaurant_id: string;
    user_id: string;
    full_name: string;
    email: string;
    staff_role: string;
    status: string;
    must_change_password: boolean;
    created_at: string;
    updated_at: string;
  }[],
): Promise<StaffRecordView[]> {
  if (rows.length === 0) return [];
  const staffIds = rows.map((r) => r.id);

  const [branchAccessRes, branchesRes, assignmentsRes, tablesRes] = await Promise.all([
    supabaseAdmin
      .from("staff_branch_access")
      .select("staff_id, branch_id")
      .eq("restaurant_id", restaurantId)
      .in("staff_id", staffIds),
    supabaseAdmin.from("branches").select("id, name").eq("restaurant_id", restaurantId),
    supabaseAdmin
      .from("staff_table_assignments")
      .select("staff_id, table_id")
      .eq("restaurant_id", restaurantId)
      .eq("status", "active")
      .in("staff_id", staffIds),
    supabaseAdmin
      .from("restaurant_tables")
      .select("id, table_number")
      .eq("restaurant_id", restaurantId),
  ]);

  const branchNameById = new Map((branchesRes.data ?? []).map((b) => [b.id, b.name]));
  const tableNumberById = new Map((tablesRes.data ?? []).map((t) => [t.id, t.table_number]));

  const branchesByStaff = new Map<string, string[]>();
  for (const ba of branchAccessRes.data ?? []) {
    const list = branchesByStaff.get(ba.staff_id) ?? [];
    list.push(ba.branch_id);
    branchesByStaff.set(ba.staff_id, list);
  }

  const tablesByStaff = new Map<string, string[]>();
  for (const a of assignmentsRes.data ?? []) {
    const list = tablesByStaff.get(a.staff_id) ?? [];
    list.push(a.table_id);
    tablesByStaff.set(a.staff_id, list);
  }

  return rows.map((r) => {
    const staffRole = r.staff_role as StaffRole;
    const branchIds = branchesByStaff.get(r.id) ?? [];
    const assignedTableIds = tablesByStaff.get(r.id) ?? [];
    return {
      id: r.id,
      restaurantId: r.restaurant_id,
      userId: r.user_id,
      fullName: r.full_name,
      email: r.email,
      staffRole,
      membershipRole: mapStaffRoleToMembershipRole(staffRole),
      status: r.status as MembershipStatus,
      mustChangePassword: r.must_change_password,
      branchIds,
      branchNames: branchIds.map((id) => branchNameById.get(id) ?? "Branch"),
      assignedTableIds,
      assignedTableNumbers: assignedTableIds.map((id) => tableNumberById.get(id) ?? "?"),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  });
}

export const supabaseStaffRepository: StaffRepository = {
  async findAuthUserByEmail(email) {
    const normalized = email.trim().toLowerCase();
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
    if (error || !data) return null;
    const found = data.users.find((u) => u.email?.toLowerCase() === normalized);
    return found ? { id: found.id, email: found.email ?? normalized } : null;
  },

  async createAuthUserWithTempPassword(input) {
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email: input.email.trim().toLowerCase(),
      password: input.password,
      email_confirm: true,
      user_metadata: {
        full_name: input.fullName,
        must_change_password: input.mustChangePassword,
      },
    });
    if (error || !data.user) {
      throw new ConflictError(error?.message ?? "Unable to provision staff auth account.");
    }
    await supabaseAdmin.from("user_profiles").upsert({
      id: data.user.id,
      full_name: input.fullName,
    });
    return { id: data.user.id, email: data.user.email ?? input.email };
  },

  async listStaff(restaurantId) {
    const { data, error } = await supabaseAdmin
      .from("restaurant_staff")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false });
    if (error || !data) return [];
    return hydrateStaffRows(restaurantId, data);
  },

  async findStaffById(restaurantId, staffId) {
    const { data, error } = await supabaseAdmin
      .from("restaurant_staff")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .eq("id", staffId)
      .maybeSingle();
    if (error || !data) return null;
    const hydrated = await hydrateStaffRows(restaurantId, [data]);
    return hydrated[0] ?? null;
  },

  async findStaffByUserId(restaurantId, userId) {
    const { data, error } = await supabaseAdmin
      .from("restaurant_staff")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error || !data) return null;
    const hydrated = await hydrateStaffRows(restaurantId, [data]);
    return hydrated[0] ?? null;
  },

  async listUserStaffMemberships(userId) {
    const { data, error } = await supabaseAdmin
      .from("restaurant_staff")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "active");
    if (error || !data || data.length === 0) return [];

    const restIds = Array.from(new Set(data.map((r) => r.restaurant_id)));
    const { data: rests } = await supabaseAdmin
      .from("restaurants")
      .select("id, name, slug, status")
      .in("id", restIds);
    const restMap = new Map((rests ?? []).map((r) => [r.id, r]));

    const results = [];
    for (const row of data) {
      const rest = restMap.get(row.restaurant_id);
      if (!rest) continue;
      const [hydrated] = await hydrateStaffRows(row.restaurant_id, [row]);
      if (!hydrated) continue;
      results.push({
        staff: hydrated,
        restaurantName: rest.name,
        restaurantSlug: rest.slug,
        restaurantStatus: rest.status,
      });
    }
    return results;
  },

  async upsertStaffAndMembership(input) {
    const membershipRole: RestaurantRole = mapStaffRoleToMembershipRole(input.staffRole);

    const { data: staffRow, error: staffErr } = await supabaseAdmin
      .from("restaurant_staff")
      .upsert(
        {
          restaurant_id: input.restaurantId,
          user_id: input.userId,
          full_name: input.fullName,
          email: input.email.trim().toLowerCase(),
          staff_role: input.staffRole,
          status: input.status,
          must_change_password: input.mustChangePassword,
          created_by: input.actorId,
        },
        { onConflict: "restaurant_id,user_id" },
      )
      .select("*")
      .single();

    if (staffErr || !staffRow) {
      throw new Error(`Failed to save staff record: ${staffErr?.message ?? "Unknown error"}`);
    }

    await supabaseAdmin.from("restaurant_members").upsert(
      {
        restaurant_id: input.restaurantId,
        user_id: input.userId,
        role: membershipRole,
        status: input.status,
      },
      { onConflict: "restaurant_id,user_id" },
    );

    await supabaseAdmin
      .from("staff_branch_access")
      .delete()
      .eq("restaurant_id", input.restaurantId)
      .eq("staff_id", staffRow.id);

    if (input.branchIds.length > 0) {
      await supabaseAdmin.from("staff_branch_access").insert(
        input.branchIds.map((branchId) => ({
          restaurant_id: input.restaurantId,
          staff_id: staffRow.id,
          branch_id: branchId,
        })),
      );
    }

    const [hydrated] = await hydrateStaffRows(input.restaurantId, [staffRow]);
    return hydrated!;
  },

  async updateStaffAndMembership(input) {
    const existing = await this.findStaffById(input.restaurantId, input.staffId);
    if (!existing) throw new NotFoundError("Staff member not found.");

    const nextRole = input.staffRole ?? existing.staffRole;
    const nextStatus = input.status ?? existing.status;
    const nextName = input.fullName ?? existing.fullName;

    const { data: updated, error } = await supabaseAdmin
      .from("restaurant_staff")
      .update({
        full_name: nextName,
        staff_role: nextRole,
        status: nextStatus,
      })
      .eq("restaurant_id", input.restaurantId)
      .eq("id", input.staffId)
      .select("*")
      .single();

    if (error || !updated) throw new NotFoundError("Staff member not found.");

    await supabaseAdmin
      .from("restaurant_members")
      .update({
        role: mapStaffRoleToMembershipRole(nextRole),
        status: nextStatus,
      })
      .eq("restaurant_id", input.restaurantId)
      .eq("user_id", existing.userId);

    if (input.branchIds) {
      await supabaseAdmin
        .from("staff_branch_access")
        .delete()
        .eq("restaurant_id", input.restaurantId)
        .eq("staff_id", input.staffId);

      await supabaseAdmin.from("staff_branch_access").insert(
        input.branchIds.map((branchId) => ({
          restaurant_id: input.restaurantId,
          staff_id: input.staffId,
          branch_id: branchId,
        })),
      );
    }

    const [hydrated] = await hydrateStaffRows(input.restaurantId, [updated]);
    return hydrated!;
  },

  async removeStaffAndMembership(restaurantId, staffId) {
    const existing = await this.findStaffById(restaurantId, staffId);
    if (!existing) throw new NotFoundError("Staff member not found.");

    await supabaseAdmin
      .from("restaurant_staff")
      .delete()
      .eq("restaurant_id", restaurantId)
      .eq("id", staffId);

    await supabaseAdmin
      .from("restaurant_members")
      .delete()
      .eq("restaurant_id", restaurantId)
      .eq("user_id", existing.userId);
  },

  async getBranchesForRestaurant(restaurantId) {
    const { data } = await supabaseAdmin
      .from("branches")
      .select("id, name, status")
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: true });
    return data ?? [];
  },

  async getTablesWithAssignments(restaurantId, branchId) {
    let tablesQuery = supabaseAdmin
      .from("restaurant_tables")
      .select("id, branch_id, table_number, display_name, capacity, status")
      .eq("restaurant_id", restaurantId)
      .order("table_number", { ascending: true });

    if (branchId) {
      tablesQuery = tablesQuery.eq("branch_id", branchId);
    }

    const [tablesRes, branchesRes, assignmentsRes, staffRes] = await Promise.all([
      tablesQuery,
      supabaseAdmin.from("branches").select("id, name").eq("restaurant_id", restaurantId),
      supabaseAdmin
        .from("staff_table_assignments")
        .select("table_id, staff_id, assigned_at")
        .eq("restaurant_id", restaurantId)
        .eq("status", "active")
        .eq("is_primary", true),
      supabaseAdmin
        .from("restaurant_staff")
        .select("id, full_name, staff_role")
        .eq("restaurant_id", restaurantId),
    ]);

    const branchById = new Map((branchesRes.data ?? []).map((b) => [b.id, b.name]));
    const staffById = new Map((staffRes.data ?? []).map((s) => [s.id, s]));
    const assignmentByTable = new Map((assignmentsRes.data ?? []).map((a) => [a.table_id, a]));

    return (tablesRes.data ?? []).map((t) => {
      const assign = assignmentByTable.get(t.id);
      const staff = assign ? staffById.get(assign.staff_id) : undefined;
      return {
        tableId: t.id,
        branchId: t.branch_id,
        branchName: branchById.get(t.branch_id) ?? "Branch",
        tableNumber: t.table_number,
        displayName: t.display_name,
        capacity: t.capacity,
        status: t.status as "active" | "inactive",
        assignedStaffId: assign?.staff_id ?? null,
        assignedStaffName: staff?.full_name ?? null,
        assignedStaffRole: (staff?.staff_role as StaffRole | undefined) ?? null,
        assignedAt: assign?.assigned_at ?? null,
      };
    });
  },

  async assignTables(input) {
    // Unassign any previous primary waiter on these tables (preserves history)
    await supabaseAdmin
      .from("staff_table_assignments")
      .update({ status: "unassigned", unassigned_at: new Date().toISOString() })
      .eq("restaurant_id", input.restaurantId)
      .in("table_id", input.tableIds)
      .eq("status", "active")
      .eq("is_primary", true);

    await supabaseAdmin.from("staff_table_assignments").insert(
      input.tableIds.map((tableId) => ({
        restaurant_id: input.restaurantId,
        branch_id: input.branchId,
        staff_id: input.staffId,
        table_id: tableId,
        is_primary: true,
        assigned_by: input.assignedBy,
        status: "active",
      })),
    );
  },

  async unassignTable(restaurantId, tableId) {
    await supabaseAdmin
      .from("staff_table_assignments")
      .update({ status: "unassigned", unassigned_at: new Date().toISOString() })
      .eq("restaurant_id", restaurantId)
      .eq("table_id", tableId)
      .eq("status", "active");
  },

  async unassignAllTablesForStaff(restaurantId, staffId) {
    await supabaseAdmin
      .from("staff_table_assignments")
      .update({ status: "unassigned", unassigned_at: new Date().toISOString() })
      .eq("restaurant_id", restaurantId)
      .eq("staff_id", staffId)
      .eq("status", "active");
  },

  async createStaffInvitation(input) {
    const { data, error } = await supabaseAdmin
      .from("staff_invitations")
      .insert({
        restaurant_id: input.restaurantId,
        branch_id: input.branchId,
        email: input.email.trim().toLowerCase(),
        staff_role: input.staffRole,
        token_hash: input.tokenHash,
        expires_at: input.expiresAt,
        created_by: input.createdBy,
      })
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(`Failed to create staff invitation: ${error?.message ?? "Unknown error"}`);
    }

    const { data: branch } = await supabaseAdmin
      .from("branches")
      .select("name")
      .eq("id", input.branchId)
      .maybeSingle();

    return {
      id: data.id,
      restaurantId: data.restaurant_id,
      branchId: data.branch_id,
      branchName: branch?.name ?? "Branch",
      email: data.email,
      staffRole: data.staff_role as StaffRole,
      status: "pending",
      expiresAt: data.expires_at,
      acceptedAt: data.accepted_at,
      revokedAt: data.revoked_at,
      createdAt: data.created_at,
    };
  },

  async findInvitationByTokenHash(tokenHash) {
    const { data, error } = await supabaseAdmin
      .from("staff_invitations")
      .select("*")
      .eq("token_hash", tokenHash)
      .maybeSingle();

    if (error || !data) return null;

    const [restRes, branchRes] = await Promise.all([
      supabaseAdmin.from("restaurants").select("name").eq("id", data.restaurant_id).maybeSingle(),
      supabaseAdmin.from("branches").select("name").eq("id", data.branch_id).maybeSingle(),
    ]);

    return {
      id: data.id,
      restaurantId: data.restaurant_id,
      restaurantName: restRes.data?.name ?? "Restaurant",
      branchId: data.branch_id,
      branchName: branchRes.data?.name ?? "Branch",
      email: data.email,
      staffRole: data.staff_role as StaffRole,
      expiresAt: data.expires_at,
      acceptedAt: data.accepted_at,
      revokedAt: data.revoked_at,
    };
  },

  async markInvitationAccepted(invitationId) {
    const { data, error } = await supabaseAdmin
      .from("staff_invitations")
      .update({ accepted_at: new Date().toISOString() })
      .eq("id", invitationId)
      .is("accepted_at", null)
      .is("revoked_at", null)
      .select("id")
      .maybeSingle();

    return Boolean(!error && data);
  },

  async revokeInvitation(restaurantId, invitationId) {
    await supabaseAdmin
      .from("staff_invitations")
      .update({ revoked_at: new Date().toISOString() })
      .eq("restaurant_id", restaurantId)
      .eq("id", invitationId)
      .is("accepted_at", null);
  },

  async listInvitations(restaurantId) {
    const [invRes, branchRes] = await Promise.all([
      supabaseAdmin
        .from("staff_invitations")
        .select("*")
        .eq("restaurant_id", restaurantId)
        .order("created_at", { ascending: false })
        .limit(50),
      supabaseAdmin.from("branches").select("id, name").eq("restaurant_id", restaurantId),
    ]);

    const branchById = new Map((branchRes.data ?? []).map((b) => [b.id, b.name]));
    const nowMs = Date.now();

    return (invRes.data ?? []).map((inv) => {
      let status: StaffInvitationView["status"] = "pending";
      if (inv.revoked_at) status = "revoked";
      else if (inv.accepted_at) status = "accepted";
      else if (new Date(inv.expires_at).getTime() <= nowMs) status = "expired";

      return {
        id: inv.id,
        restaurantId: inv.restaurant_id,
        branchId: inv.branch_id,
        branchName: branchById.get(inv.branch_id) ?? "Branch",
        email: inv.email,
        staffRole: inv.staff_role as StaffRole,
        status,
        expiresAt: inv.expires_at,
        acceptedAt: inv.accepted_at,
        revokedAt: inv.revoked_at,
        createdAt: inv.created_at,
      };
    });
  },

  async listStaffActivityLogs(restaurantId) {
    const { data, error } = await supabaseAdmin
      .from("staff_activity_logs")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error || !data) return [];
    const actorIds = Array.from(
      new Set(data.map((d) => d.actor_id).filter((id): id is string => Boolean(id))),
    );
    const profilesRes =
      actorIds.length > 0
        ? await supabaseAdmin.from("user_profiles").select("id, full_name").in("id", actorIds)
        : { data: [] };
    const nameById = new Map((profilesRes.data ?? []).map((p) => [p.id, p.full_name]));

    return data.map((row) => ({
      id: row.id,
      restaurantId: row.restaurant_id,
      branchId: row.branch_id,
      staffId: row.staff_id,
      actorId: row.actor_id,
      actorName: row.actor_id ? (nameById.get(row.actor_id) ?? "Owner") : "System",
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      metadata: (row.metadata ?? {}) as Record<
        string,
        string | number | boolean | null
      >,
      createdAt: row.created_at,
    }));
  },

  async recordStaffActivity(input) {
    await supabaseAdmin.from("staff_activity_logs").insert({
      restaurant_id: input.restaurantId,
      branch_id: input.branchId ?? null,
      staff_id: input.staffId ?? null,
      actor_id: input.actorId,
      action: input.action,
      entity_type: input.entityType,
      entity_id: input.entityId ?? null,
      metadata: (input.metadata ?? {}) as Json,
    });
  },

  async listActiveOrdersForTables(restaurantId, tableIds) {
    if (tableIds.length === 0) return [];
    const { data: orders } = await supabaseAdmin
      .from("orders")
      .select("id, order_number, table_id, status, total_amount, placed_at")
      .eq("restaurant_id", restaurantId)
      .in("table_id", tableIds)
      .in("status", ["placed", "confirmed", "preparing", "ready"])
      .order("placed_at", { ascending: true });

    if (!orders || orders.length === 0) return [];
    const orderIds = orders.map((o) => o.id);

    const [tablesRes, itemsRes] = await Promise.all([
      supabaseAdmin
        .from("restaurant_tables")
        .select("id, table_number")
        .eq("restaurant_id", restaurantId)
        .in("id", tableIds),
      supabaseAdmin
        .from("order_items")
        .select("order_id, item_name_snapshot, quantity")
        .eq("restaurant_id", restaurantId)
        .in("order_id", orderIds),
    ]);

    const tableMap = new Map((tablesRes.data ?? []).map((t) => [t.id, t.table_number]));
    const itemsMap = new Map<string, string[]>();
    for (const it of itemsRes.data ?? []) {
      const list = itemsMap.get(it.order_id) ?? [];
      list.push(`${it.quantity}× ${it.item_name_snapshot}`);
      itemsMap.set(it.order_id, list);
    }

    return orders.map((o) => ({
      id: o.id,
      orderNumber: o.order_number,
      tableId: o.table_id,
      tableNumber: tableMap.get(o.table_id) ?? "?",
      status: o.status as WaiterOrderSummaryView["status"],
      totalAmount: Number(o.total_amount),
      placedAt: o.placed_at,
      itemsSummary: itemsMap.get(o.id) ?? [],
    }));
  },
};
