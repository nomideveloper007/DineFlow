import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors/app-error";
import type { KitchenRepository } from "@/modules/kitchen/kitchen.repository.server";
import type { KitchenOrderView } from "@/modules/kitchen/kitchen.types";
import { mapStaffRoleToMembershipRole } from "@/modules/staff/staff-permissions";
import type { StaffRepository } from "@/modules/staff/staff.repository.server";
import {
  acceptStaffInvitation,
  assignTablesToStaff,
  createStaffInvitationLink,
  createStaffMember,
  getTableAssignmentsOverview,
  getWaiterDashboard,
  listRestaurantStaff,
  listStaffActivityLogs,
  markWaiterOrderServed,
  removeStaffMember,
  resolveKitchenPortalContext,
  revokeStaffInvitation,
  unassignTableFromStaff,
  updateStaffMember,
  validateStaffInvitationToken,
} from "@/modules/staff/staff.service.server";
import type {
  StaffActivityLogView,
  StaffInvitationView,
  StaffRecordView,
  TableAssignmentSlotView,
  WaiterOrderSummaryView,
} from "@/modules/staff/staff.types";
import type {
  AuthenticatedUser,
  MembershipStatus,
  OrderStatus,
  StaffRole,
} from "@/types/domain";
import { InMemoryDineFlowHarness } from "../helpers/in-memory-platform";

class InMemoryStaffRepository implements StaffRepository {
  staffRecords = new Map<string, StaffRecordView>();
  branches = new Map<
    string,
    { id: string; restaurantId: string; name: string; status: string }
  >();
  tables = new Map<
    string,
    {
      id: string;
      restaurantId: string;
      branchId: string;
      tableNumber: string;
      displayName: string;
      capacity: number;
      isActive: boolean;
    }
  >();
  assignments = new Map<
    string,
    {
      id: string;
      restaurantId: string;
      branchId: string;
      staffId: string;
      tableId: string;
      assignedAt: string;
      status: "active" | "unassigned";
    }
  >();
  invitations = new Map<string, StaffInvitationView & { tokenHash: string }>();
  activityLogs: StaffActivityLogView[] = [];
  orders = new Map<
    string,
    WaiterOrderSummaryView & { restaurantId: string; branchId: string; branchName: string }
  >();
  userRequests = new Map<string, (method?: string) => Request>();

  constructor(private readonly base: InMemoryDineFlowHarness) {}

  async findAuthUserByEmail(email: string) {
    const normalized = email.trim().toLowerCase();
    for (const user of this.base.usersById.values()) {
      if (user.email.toLowerCase() === normalized) {
        return { id: user.id, email: user.email };
      }
    }
    return null;
  }

  async createAuthUserWithTempPassword(input: {
    email: string;
    password: string;
    fullName: string;
    mustChangePassword: boolean;
  }) {
    const created = this.base.registerUser({
      email: input.email,
      fullName: input.fullName,
    });
    this.userRequests.set(created.user.id, created.request);
    return { id: created.user.id, email: created.user.email };
  }

  async listStaff(restaurantId: string): Promise<StaffRecordView[]> {
    return Array.from(this.staffRecords.values()).filter(
      (s) => s.restaurantId === restaurantId,
    );
  }

  async findStaffById(restaurantId: string, staffId: string) {
    const record = this.staffRecords.get(staffId);
    if (!record || record.restaurantId !== restaurantId) return null;
    return record;
  }

  async findStaffByUserId(restaurantId: string, userId: string) {
    for (const record of this.staffRecords.values()) {
      if (record.restaurantId === restaurantId && record.userId === userId) {
        return record;
      }
    }
    return null;
  }

  async listUserStaffMemberships(userId: string) {
    const result: {
      staff: StaffRecordView;
      restaurantName: string;
      restaurantSlug: string;
      restaurantStatus: string;
    }[] = [];

    for (const record of this.staffRecords.values()) {
      if (record.userId !== userId) continue;
      const restaurant = this.base.restaurants.get(record.restaurantId);
      if (!restaurant) continue;
      result.push({
        staff: record,
        restaurantName: restaurant.name,
        restaurantSlug: restaurant.slug,
        restaurantStatus: restaurant.status,
      });
    }
    return result;
  }

  async upsertStaffAndMembership(input: {
    restaurantId: string;
    userId: string;
    fullName: string;
    email: string;
    staffRole: StaffRole;
    status: MembershipStatus;
    mustChangePassword: boolean;
    branchIds: string[];
    actorId: string;
  }): Promise<StaffRecordView> {
    const existing = await this.findStaffByUserId(input.restaurantId, input.userId);
    const id = existing?.id ?? randomUUID();
    const now = new Date().toISOString();
    const branchNames = input.branchIds
      .map((idVal) => this.branches.get(idVal)?.name)
      .filter((v): v is string => Boolean(v));

    const mappedRole = mapStaffRoleToMembershipRole(input.staffRole);
    const record: StaffRecordView = {
      id,
      restaurantId: input.restaurantId,
      userId: input.userId,
      fullName: input.fullName,
      email: input.email.toLowerCase(),
      staffRole: input.staffRole,
      membershipRole: mappedRole,
      status: input.status,
      mustChangePassword: input.mustChangePassword,
      branchIds: [...input.branchIds],
      branchNames,
      assignedTableIds: existing?.assignedTableIds ?? [],
      assignedTableNumbers: existing?.assignedTableNumbers ?? [],
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    this.staffRecords.set(id, record);

    const existingMembership = this.base.memberships.find(
      (m) => m.restaurantId === input.restaurantId && m.userId === input.userId,
    );
    if (existingMembership) {
      existingMembership.role = mappedRole;
      existingMembership.status = input.status;
    } else {
      this.base.memberships.push({
        id: randomUUID(),
        restaurantId: input.restaurantId,
        userId: input.userId,
        role: mappedRole,
        status: input.status,
        createdAt: now,
      });
    }

    return record;
  }

  async updateStaffAndMembership(input: {
    restaurantId: string;
    staffId: string;
    fullName?: string;
    staffRole?: StaffRole;
    status?: MembershipStatus;
    branchIds?: string[];
  }): Promise<StaffRecordView> {
    const existing = await this.findStaffById(input.restaurantId, input.staffId);
    if (!existing) throw new NotFoundError("Staff member not found.");

    const updated: StaffRecordView = {
      ...existing,
      fullName: input.fullName ?? existing.fullName,
      staffRole: input.staffRole ?? existing.staffRole,
      status: input.status ?? existing.status,
      branchIds: input.branchIds ? [...input.branchIds] : existing.branchIds,
      branchNames: (input.branchIds ?? existing.branchIds)
        .map((bId) => this.branches.get(bId)?.name)
        .filter((v): v is string => Boolean(v)),
      updatedAt: new Date().toISOString(),
    };

    this.staffRecords.set(existing.id, updated);

    const membership = this.base.memberships.find(
      (m) => m.restaurantId === input.restaurantId && m.userId === existing.userId,
    );
    if (membership) {
      membership.role = mapStaffRoleToMembershipRole(updated.staffRole);
      membership.status = updated.status;
    }

    return updated;
  }

  async removeStaffAndMembership(restaurantId: string, staffId: string) {
    const existing = await this.findStaffById(restaurantId, staffId);
    if (!existing) throw new NotFoundError("Staff member not found.");
    this.staffRecords.delete(staffId);
    const idx = this.base.memberships.findIndex(
      (m) => m.restaurantId === restaurantId && m.userId === existing.userId,
    );
    if (idx >= 0) {
      this.base.memberships.splice(idx, 1);
    }
  }

  async getBranchesForRestaurant(restaurantId: string) {
    return Array.from(this.branches.values())
      .filter((b) => b.restaurantId === restaurantId)
      .map(({ id, name, status }) => ({ id, name, status }));
  }

  async getTablesWithAssignments(
    restaurantId: string,
    branchId?: string | null,
  ): Promise<TableAssignmentSlotView[]> {
    const tables = Array.from(this.tables.values()).filter(
      (t) =>
        t.restaurantId === restaurantId &&
        (!branchId || t.branchId === branchId),
    );
    return tables.map((t) => {
      const activeAssignment = Array.from(this.assignments.values()).find(
        (a) => a.tableId === t.id && a.status === "active",
      );
      const staff = activeAssignment
        ? this.staffRecords.get(activeAssignment.staffId) ?? null
        : null;
      return {
        tableId: t.id,
        tableNumber: t.tableNumber,
        displayName: t.displayName,
        branchId: t.branchId,
        branchName: this.branches.get(t.branchId)?.name ?? "Branch",
        capacity: t.capacity,
        status: t.isActive ? ("active" as const) : ("inactive" as const),
        assignedStaffId: staff?.id ?? null,
        assignedStaffName: staff?.fullName ?? null,
        assignedStaffRole: staff?.staffRole ?? null,
        assignedAt: activeAssignment?.assignedAt ?? null,
      };
    });
  }

  async assignTables(input: {
    restaurantId: string;
    branchId: string;
    staffId: string;
    tableIds: string[];
  }) {
    for (const tableId of input.tableIds) {
      for (const existing of this.assignments.values()) {
        if (existing.tableId === tableId && existing.status === "active") {
          existing.status = "unassigned";
        }
      }
      const id = randomUUID();
      this.assignments.set(id, {
        id,
        restaurantId: input.restaurantId,
        branchId: input.branchId,
        staffId: input.staffId,
        tableId,
        assignedAt: new Date().toISOString(),
        status: "active",
      });
    }
    this.recomputeAssignedCounts(input.restaurantId);
  }

  async unassignTable(restaurantId: string, tableId: string) {
    for (const existing of this.assignments.values()) {
      if (
        existing.restaurantId === restaurantId &&
        existing.tableId === tableId &&
        existing.status === "active"
      ) {
        existing.status = "unassigned";
      }
    }
    this.recomputeAssignedCounts(restaurantId);
  }

  async unassignAllTablesForStaff(restaurantId: string, staffId: string) {
    for (const existing of this.assignments.values()) {
      if (
        existing.restaurantId === restaurantId &&
        existing.staffId === staffId &&
        existing.status === "active"
      ) {
        existing.status = "unassigned";
      }
    }
    this.recomputeAssignedCounts(restaurantId);
  }

  private recomputeAssignedCounts(restaurantId: string) {
    for (const staff of this.staffRecords.values()) {
      if (staff.restaurantId !== restaurantId) continue;
      const activeTableIds = Array.from(this.assignments.values())
        .filter((a) => a.staffId === staff.id && a.status === "active")
        .map((a) => a.tableId);
      staff.assignedTableIds = activeTableIds;
      staff.assignedTableNumbers = activeTableIds
        .map((id) => this.tables.get(id)?.tableNumber)
        .filter((v): v is string => Boolean(v));
    }
  }

  async createStaffInvitation(input: {
    restaurantId: string;
    branchId: string;
    email: string;
    staffRole: StaffRole;
    tokenHash: string;
    expiresAt: string;
    createdBy: string;
  }): Promise<StaffInvitationView> {
    const existingPending = Array.from(this.invitations.values()).find(
      (i) =>
        i.restaurantId === input.restaurantId &&
        i.email === input.email &&
        !i.acceptedAt &&
        !i.revokedAt,
    );
    if (existingPending) {
      throw new ConflictError("An active invitation already exists for this email.");
    }
    const id = randomUUID();
    const record: StaffInvitationView & { tokenHash: string } = {
      id,
      restaurantId: input.restaurantId,
      branchId: input.branchId,
      branchName: this.branches.get(input.branchId)?.name ?? "Branch",
      email: input.email,
      staffRole: input.staffRole,
      status: "pending",
      expiresAt: input.expiresAt,
      acceptedAt: null,
      revokedAt: null,
      createdAt: new Date().toISOString(),
      tokenHash: input.tokenHash,
    };
    this.invitations.set(id, record);
    return record;
  }

  async findInvitationByTokenHash(tokenHash: string) {
    for (const inv of this.invitations.values()) {
      if (inv.tokenHash === tokenHash) {
        return {
          id: inv.id,
          restaurantId: inv.restaurantId,
          restaurantName:
            this.base.restaurants.get(inv.restaurantId)?.name ?? "Restaurant",
          branchId: inv.branchId,
          branchName: inv.branchName,
          email: inv.email,
          staffRole: inv.staffRole,
          expiresAt: inv.expiresAt,
          acceptedAt: inv.acceptedAt,
          revokedAt: inv.revokedAt,
        };
      }
    }
    return null;
  }

  async markInvitationAccepted(invitationId: string): Promise<boolean> {
    const inv = this.invitations.get(invitationId);
    if (!inv || inv.acceptedAt || inv.revokedAt) return false;
    inv.acceptedAt = new Date().toISOString();
    inv.status = "accepted";
    return true;
  }

  async revokeInvitation(restaurantId: string, invitationId: string) {
    const inv = this.invitations.get(invitationId);
    if (!inv || inv.restaurantId !== restaurantId) {
      throw new NotFoundError("Invitation not found.");
    }
    inv.revokedAt = new Date().toISOString();
    inv.status = "revoked";
  }

  async listInvitations(restaurantId: string) {
    return Array.from(this.invitations.values()).filter(
      (i) => i.restaurantId === restaurantId,
    );
  }

  async listStaffActivityLogs(restaurantId: string) {
    return this.activityLogs.filter((l) => l.restaurantId === restaurantId);
  }

  async recordStaffActivity(input: {
    restaurantId: string;
    branchId?: string | null;
    staffId?: string | null;
    actorId: string;
    action: string;
    entityType: string;
    entityId?: string | null;
    metadata?: Record<string, unknown>;
  }) {
    this.activityLogs.unshift({
      id: randomUUID(),
      restaurantId: input.restaurantId,
      branchId: input.branchId ?? null,
      staffId: input.staffId ?? null,
      actorId: input.actorId,
      actorName: this.base.usersById.get(input.actorId)?.fullName ?? null,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      metadata: (input.metadata ?? {}) as Record<
        string,
        string | number | boolean | null
      >,
      createdAt: new Date().toISOString(),
    });
  }

  async listActiveOrdersForTables(restaurantId: string, tableIds: string[]) {
    const set = new Set(tableIds);
    return Array.from(this.orders.values()).filter(
      (o) =>
        o.restaurantId === restaurantId &&
        set.has(o.tableId) &&
        o.status !== "served" &&
        o.status !== "cancelled",
    );
  }
}

class MockKitchenRepo {
  constructor(private readonly staffRepo: InMemoryStaffRepository) {}

  async findOrderById(
    restaurantId: string,
    orderId: string,
  ): Promise<KitchenOrderView | null> {
    const o = this.staffRepo.orders.get(orderId);
    if (!o || o.restaurantId !== restaurantId) return null;
    return {
      id: o.id,
      restaurantId: o.restaurantId,
      branchId: o.branchId,
      branchName: o.branchName,
      tableId: o.tableId,
      tableNumber: o.tableNumber,
      tableDisplayName: `Table ${o.tableNumber}`,
      orderNumber: o.orderNumber,
      status: o.status,
      paymentMethod: "cash_at_table",
      paymentStatus: "pending",
      totalAmount: o.totalAmount,
      customerNote: null,
      placedAt: o.placedAt,
      updatedAt: o.placedAt,
      items: [],
    };
  }

  async transitionOrderStatusAtomic(input: {
    restaurantId: string;
    orderId: string;
    newStatus: OrderStatus;
  }) {
    const o = this.staffRepo.orders.get(input.orderId);
    if (o && o.restaurantId === input.restaurantId) {
      o.status = input.newStatus;
    }
    return { order: o };
  }
}

describe("Phase 9 — Staff Management, Table Assignment & Separate Kitchen Access Integration", () => {
  let base: InMemoryDineFlowHarness;
  let staffRepo: InMemoryStaffRepository;
  let kitchenRepo: MockKitchenRepo;

  let ownerA: { user: AuthenticatedUser; token: string; request: (method?: string) => Request };
  let ownerB: { user: AuthenticatedUser; token: string; request: (method?: string) => Request };
  let restAId: string;
  let restBId: string;
  let branchA1Id: string;
  let branchA2Id: string;
  let branchB1Id: string;
  let tableA1Id: string;
  let tableA2Id: string;
  let tableB1Id: string;

  beforeEach(() => {
    base = new InMemoryDineFlowHarness();
    staffRepo = new InMemoryStaffRepository(base);
    kitchenRepo = new MockKitchenRepo(staffRepo);

    ownerA = base.registerUser({ email: "ownera@dineflow.test", fullName: "Owner A" });
    ownerB = base.registerUser({ email: "ownerb@dineflow.test", fullName: "Owner B" });

    restAId = randomUUID();
    restBId = randomUUID();
    const now = new Date().toISOString();

    base.restaurants.set(restAId, {
      id: restAId,
      name: "Bistro Alpha",
      slug: "bistro-alpha",
      email: "alpha@dineflow.test",
      phone: null,
      address: null,
      status: "active",
      createdBy: ownerA.user.id,
      createdAt: now,
      updatedAt: now,
    });
    base.restaurants.set(restBId, {
      id: restBId,
      name: "Cafe Beta",
      slug: "cafe-beta",
      email: "beta@dineflow.test",
      phone: null,
      address: null,
      status: "active",
      createdBy: ownerB.user.id,
      createdAt: now,
      updatedAt: now,
    });

    base.memberships.push(
      {
        id: randomUUID(),
        restaurantId: restAId,
        userId: ownerA.user.id,
        role: "owner",
        status: "active",
        createdAt: now,
      },
      {
        id: randomUUID(),
        restaurantId: restBId,
        userId: ownerB.user.id,
        role: "owner",
        status: "active",
        createdAt: now,
      },
    );

    branchA1Id = randomUUID();
    branchA2Id = randomUUID();
    branchB1Id = randomUUID();
    staffRepo.branches.set(branchA1Id, {
      id: branchA1Id,
      restaurantId: restAId,
      name: "Main Branch",
      status: "active",
    });
    staffRepo.branches.set(branchA2Id, {
      id: branchA2Id,
      restaurantId: restAId,
      name: "Mall Branch",
      status: "active",
    });
    staffRepo.branches.set(branchB1Id, {
      id: branchB1Id,
      restaurantId: restBId,
      name: "Beta Branch",
      status: "active",
    });

    tableA1Id = randomUUID();
    tableA2Id = randomUUID();
    tableB1Id = randomUUID();
    staffRepo.tables.set(tableA1Id, {
      id: tableA1Id,
      restaurantId: restAId,
      branchId: branchA1Id,
      tableNumber: "01",
      displayName: "Table 01",
      capacity: 4,
      isActive: true,
    });
    staffRepo.tables.set(tableA2Id, {
      id: tableA2Id,
      restaurantId: restAId,
      branchId: branchA1Id,
      tableNumber: "02",
      displayName: "Table 02",
      capacity: 4,
      isActive: true,
    });
    staffRepo.tables.set(tableB1Id, {
      id: tableB1Id,
      restaurantId: restBId,
      branchId: branchB1Id,
      tableNumber: "01",
      displayName: "Table 01",
      capacity: 2,
      isActive: true,
    });
  });

  const deps = () => ({
    authRepo: base.authRepo,
    staffRepo,
    kitchenRepo: kitchenRepo as unknown as KitchenRepository,
  });

  it("creates waiter & kitchen staff, enforces branch isolation, and logs activity", async () => {
    const waiter = await createStaffMember(
      ownerA.request("POST"),
      {
        restaurantId: restAId,
        fullName: "Ahmed Waiter",
        email: "ahmed@bistro.test",
        staffRole: "waiter",
        branchIds: [branchA1Id],
        temporaryPassword: "TempPassword123!",
      },
      deps(),
    );

    expect(waiter.staffRole).toBe("waiter");
    expect(waiter.branchNames).toEqual(["Main Branch"]);

    // Cross-restaurant branch rejection
    await expect(
      createStaffMember(
        ownerA.request("POST"),
        {
          restaurantId: restAId,
          fullName: "Cross Branch",
          email: "cross@bistro.test",
          staffRole: "waiter",
          branchIds: [branchB1Id],
        },
        deps(),
      ),
    ).rejects.toThrow(AuthorizationError);

    const logs = await listStaffActivityLogs(ownerA.request(), restAId, deps());
    expect(logs.length).toBeGreaterThan(0);
  });

  it("handles table assignment, reassignment, waiter isolation, and immediate deactivation", async () => {
    const waiter1 = await createStaffMember(
      ownerA.request("POST"),
      {
        restaurantId: restAId,
        fullName: "Ahmed",
        email: "ahmed@bistro.test",
        staffRole: "waiter",
        branchIds: [branchA1Id],
        temporaryPassword: "TempPassword123!",
      },
      deps(),
    );
    const waiter2 = await createStaffMember(
      ownerA.request("POST"),
      {
        restaurantId: restAId,
        fullName: "Ali",
        email: "ali@bistro.test",
        staffRole: "waiter",
        branchIds: [branchA1Id],
        temporaryPassword: "TempPassword123!",
      },
      deps(),
    );

    const waiter1Req = staffRepo.userRequests.get(waiter1.userId)!;

    await assignTablesToStaff(
      ownerA.request("POST"),
      {
        restaurantId: restAId,
        branchId: branchA1Id,
        staffId: waiter1.id,
        tableIds: [tableA1Id],
      },
      deps(),
    );

    // Order on Table 01 (assigned to Ahmed) and Order on Table 02 (unassigned)
    const order1Id = randomUUID();
    const order2Id = randomUUID();
    staffRepo.orders.set(order1Id, {
      id: order1Id,
      restaurantId: restAId,
      branchId: branchA1Id,
      orderNumber: "DF-1001",
      tableId: tableA1Id,
      tableNumber: "01",
      branchName: "Main Branch",
      status: "ready",
      totalAmount: 1200,
      placedAt: new Date().toISOString(),
      itemsSummary: ["1x Classic Burger"],
    });
    staffRepo.orders.set(order2Id, {
      id: order2Id,
      restaurantId: restAId,
      branchId: branchA1Id,
      orderNumber: "DF-1002",
      tableId: tableA2Id,
      tableNumber: "02",
      branchName: "Main Branch",
      status: "ready",
      totalAmount: 900,
      placedAt: new Date().toISOString(),
      itemsSummary: ["1x Fries"],
    });

    // Ahmed sees only Table 01 and Order 1
    const ahmedDash = await getWaiterDashboard(waiter1Req(), deps());
    expect(ahmedDash.assignedTables.map((t) => t.tableId)).toEqual([tableA1Id]);
    expect(ahmedDash.activeOrders.map((o) => o.id)).toEqual([order1Id]);

    // Ahmed cannot mark unassigned Table 02 order as served
    await expect(
      markWaiterOrderServed(waiter1Req("POST"), { orderId: order2Id }, deps()),
    ).rejects.toThrow(AuthorizationError);

    // Ahmed can mark assigned Table 01 order as served
    await markWaiterOrderServed(waiter1Req("POST"), { orderId: order1Id }, deps());
    expect(staffRepo.orders.get(order1Id)?.status).toBe("served");

    // Reassign Table 01 to Ali -> Ahmed loses access immediately
    await assignTablesToStaff(
      ownerA.request("POST"),
      {
        restaurantId: restAId,
        branchId: branchA1Id,
        staffId: waiter2.id,
        tableIds: [tableA1Id],
      },
      deps(),
    );
    const overview = await getTableAssignmentsOverview(
      ownerA.request(),
      restAId,
      branchA1Id,
      deps(),
    );
    expect(
      overview.tables.find((t) => t.tableId === tableA1Id)?.assignedStaffId,
    ).toBe(waiter2.id);

    // Unassign table
    await unassignTableFromStaff(
      ownerA.request("POST"),
      { restaurantId: restAId, tableId: tableA1Id },
      deps(),
    );

    // Deactivate Ahmed -> Ahmed loses dashboard access immediately
    await updateStaffMember(
      ownerA.request("PATCH"),
      { restaurantId: restAId, staffId: waiter1.id, status: "inactive" },
      deps(),
    );
    await expect(getWaiterDashboard(waiter1Req(), deps())).rejects.toThrow(
      AuthorizationError,
    );

    // Remove staff member
    await removeStaffMember(
      ownerA.request("DELETE"),
      { restaurantId: restAId, staffId: waiter1.id },
      deps(),
    );
    const remaining = await listRestaurantStaff(ownerA.request(), restAId, deps());
    expect(remaining.some((s) => s.id === waiter1.id)).toBe(false);
  });

  it("enforces single-use, email-bound, revocable, non-expired kitchen invitation links", async () => {
    const inviteResult = await createStaffInvitationLink(
      ownerA.request("POST"),
      {
        restaurantId: restAId,
        branchId: branchA1Id,
        email: "chef@bistro.test",
        staffRole: "kitchen_staff",
        expiresInHours: 24,
      },
      deps(),
    );

    const rawToken = inviteResult.inviteUrl.split("/").pop()!;

    // Duplicate pending invitation rejected
    await expect(
      createStaffInvitationLink(
        ownerA.request("POST"),
        {
          restaurantId: restAId,
          branchId: branchA1Id,
          email: "chef@bistro.test",
          staffRole: "kitchen_staff",
          expiresInHours: 24,
        },
        deps(),
      ),
    ).rejects.toThrow(ConflictError);

    // Invalid token rejected
    const invalidCheck = await validateStaffInvitationToken("not-a-real-token", deps());
    expect(invalidCheck.valid).toBe(false);

    // Valid token check
    const validCheck = await validateStaffInvitationToken(rawToken, deps());
    expect(validCheck.valid).toBe(true);
    expect(validCheck.invitation?.email).toBe("chef@bistro.test");

    // Wrong authenticated email cannot accept
    const wrongUser = base.registerUser({
      email: "stranger@bistro.test",
      fullName: "Stranger",
    });
    await expect(
      acceptStaffInvitation(wrongUser.request("POST"), { token: rawToken }, deps()),
    ).rejects.toThrow(AuthorizationError);

    // Correct user accepts -> redirected to /kitchen/dashboard
    const chefUser = base.registerUser({
      email: "chef@bistro.test",
      fullName: "Chef Tariq",
    });
    const accepted = await acceptStaffInvitation(
      chefUser.request("POST"),
      { token: rawToken, fullName: "Chef Tariq" },
      deps(),
    );
    expect(accepted.redirectTo).toBe("/kitchen/dashboard");

    // Reusing same token fails
    await expect(
      acceptStaffInvitation(chefUser.request("POST"), { token: rawToken }, deps()),
    ).rejects.toThrow(ValidationError);

    // Kitchen context resolves strictly to Bistro Alpha / Main Branch
    const kitchenCtx = await resolveKitchenPortalContext(chefUser.request(), deps());
    expect(kitchenCtx.restaurantId).toBe(restAId);
    expect(kitchenCtx.branchIds).toEqual([branchA1Id]);
    expect(kitchenCtx.capabilities.canAccessOwnerDashboard).toBe(false);

    // Kitchen staff cannot access Waiter dashboard or Owner staff list
    await expect(getWaiterDashboard(chefUser.request(), deps())).rejects.toThrow(
      AuthorizationError,
    );
    await expect(
      listRestaurantStaff(chefUser.request(), restAId, deps()),
    ).rejects.toThrow(AuthorizationError);

    // Revoked invitation cannot be accepted
    const invite2 = await createStaffInvitationLink(
      ownerA.request("POST"),
      {
        restaurantId: restAId,
        branchId: branchA2Id,
        email: "sous@bistro.test",
        staffRole: "kitchen_manager",
        expiresInHours: 24,
      },
      deps(),
    );
    const rawToken2 = invite2.inviteUrl.split("/").pop()!;
    await revokeStaffInvitation(
      ownerA.request("POST"),
      { restaurantId: restAId, invitationId: invite2.invitation.id },
      deps(),
    );
    const revokedCheck = await validateStaffInvitationToken(rawToken2, deps());
    expect(revokedCheck.valid).toBe(false);
  });

  it("prevents cross-restaurant access and supports multi-restaurant isolation", async () => {
    const multiUser = base.registerUser({
      email: "multi@dineflow.test",
      fullName: "Multi User",
    });

    const waiterA = await createStaffMember(
      ownerA.request("POST"),
      {
        restaurantId: restAId,
        fullName: "Multi User",
        email: "multi@dineflow.test",
        staffRole: "waiter",
        branchIds: [branchA1Id],
      },
      deps(),
    );

    // Owner B cannot list or modify Owner A staff
    await expect(
      listRestaurantStaff(ownerB.request(), restAId, deps()),
    ).rejects.toThrow(AuthorizationError);

    // Same user invited to Restaurant B gets isolated membership
    const kitchenB = await createStaffMember(
      ownerB.request("POST"),
      {
        restaurantId: restBId,
        fullName: "Multi User",
        email: "multi@dineflow.test",
        staffRole: "kitchen_staff",
        branchIds: [branchB1Id],
      },
      deps(),
    );

    expect(kitchenB.userId).toBe(waiterA.userId);
    expect(kitchenB.restaurantId).toBe(restBId);

    const kitchenCtx = await resolveKitchenPortalContext(multiUser.request(), deps());
    expect(kitchenCtx.restaurantId).toBe(restBId);
    const waiterDash = await getWaiterDashboard(multiUser.request(), deps());
    expect(waiterDash.staff.restaurantId).toBe(restAId);
  });
});
