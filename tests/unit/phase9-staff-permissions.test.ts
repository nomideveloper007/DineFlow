import { describe, expect, it } from "vitest";
import {
  getStaffCapabilities,
  isKitchenStaffRole,
  mapStaffRoleToMembershipRole,
} from "@/modules/staff/staff-permissions";
import {
  acceptStaffInvitationSchema,
  assignTablesSchema,
  createStaffInvitationSchema,
  createStaffMemberSchema,
} from "@/modules/staff/staff.schema";

describe("Phase 9 — Staff Permissions & Validation Schemas", () => {
  it("maps granular staff roles to membership roles without leaking owner privileges", () => {
    expect(mapStaffRoleToMembershipRole("waiter")).toBe("staff");
    expect(mapStaffRoleToMembershipRole("floor_staff")).toBe("staff");
    expect(mapStaffRoleToMembershipRole("cashier")).toBe("staff");
    expect(mapStaffRoleToMembershipRole("kitchen_staff")).toBe("kitchen");
    expect(mapStaffRoleToMembershipRole("kitchen_manager")).toBe("kitchen");
    expect(mapStaffRoleToMembershipRole("restaurant_manager")).toBe("manager");
  });

  it("separates waiter, kitchen, and manager capabilities strictly", () => {
    const waiter = getStaffCapabilities("waiter");
    expect(waiter.isWaiterPortalRole).toBe(true);
    expect(waiter.isKitchenPortalRole).toBe(false);
    expect(waiter.canAccessOwnerDashboard).toBe(false);
    expect(waiter.canViewAssignedTables).toBe(true);
    expect(waiter.canMarkOrderServed).toBe(true);
    expect(waiter.canViewKitchenOrders).toBe(false);
    expect(waiter.canCollectCashPayments).toBe(false);

    const kitchen = getStaffCapabilities("kitchen_staff");
    expect(kitchen.isKitchenPortalRole).toBe(true);
    expect(kitchen.isWaiterPortalRole).toBe(false);
    expect(kitchen.canViewKitchenOrders).toBe(true);
    expect(kitchen.canUpdateKitchenPrep).toBe(true);
    expect(kitchen.canCancelKitchenOrders).toBe(false);
    expect(kitchen.canCollectCashPayments).toBe(false);
    expect(kitchen.canAccessOwnerDashboard).toBe(false);

    const kitchenManager = getStaffCapabilities("kitchen_manager");
    expect(kitchenManager.isKitchenPortalRole).toBe(true);
    expect(kitchenManager.canCancelKitchenOrders).toBe(true);
    expect(kitchenManager.canAccessOwnerDashboard).toBe(false);
  });

  it("identifies kitchen portal roles accurately", () => {
    expect(isKitchenStaffRole("kitchen_staff")).toBe(true);
    expect(isKitchenStaffRole("kitchen_manager")).toBe(true);
    expect(isKitchenStaffRole("waiter")).toBe(false);
    expect(isKitchenStaffRole("cashier")).toBe(false);
  });

  it("validates staff creation, table assignment, and invitation schemas", () => {
    const validStaff = createStaffMemberSchema.safeParse({
      restaurantId: "11111111-1111-4111-8111-111111111111",
      fullName: "Bilal Ahmed",
      email: "Bilal@Example.com",
      staffRole: "waiter",
      branchIds: ["22222222-2222-4222-8222-222222222222"],
      temporaryPassword: "TempPassword123!",
      status: "active",
    });
    expect(validStaff.success).toBe(true);
    if (validStaff.success) {
      expect(validStaff.data.email).toBe("bilal@example.com");
    }

    const emptyTables = assignTablesSchema.safeParse({
      restaurantId: "11111111-1111-4111-8111-111111111111",
      branchId: "22222222-2222-4222-8222-222222222222",
      staffId: "33333333-3333-4333-8333-333333333333",
      tableIds: [],
    });
    expect(emptyTables.success).toBe(false);

    const invite = createStaffInvitationSchema.safeParse({
      restaurantId: "11111111-1111-4111-8111-111111111111",
      branchId: "22222222-2222-4222-8222-222222222222",
      email: "chef@example.com",
      staffRole: "kitchen_staff",
      expiresInHours: 48,
    });
    expect(invite.success).toBe(true);

    const shortAccept = acceptStaffInvitationSchema.safeParse({
      token: "short",
    });
    expect(shortAccept.success).toBe(false);
  });
});
