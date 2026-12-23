import { describe, expect, it } from "vitest";
import {
  listKitchenOrdersSchema,
  transitionOrderStatusSchema,
} from "@/modules/kitchen/kitchen.schema";
import { canRolePerformTransition } from "@/modules/kitchen/kitchen.service.server";

describe("DineFlow Phase 5 — Kitchen Role Permissions & Schemas", () => {
  it("enforces role-based order status transition permissions", () => {
    expect(canRolePerformTransition("kitchen", "placed", "confirmed")).toBe(true);
    expect(canRolePerformTransition("kitchen", "confirmed", "preparing")).toBe(true);
    expect(canRolePerformTransition("kitchen", "preparing", "ready")).toBe(true);
    expect(canRolePerformTransition("kitchen", "ready", "served")).toBe(true);
    expect(canRolePerformTransition("kitchen", "placed", "cancelled")).toBe(true);

    // Staff can confirm and serve, but cannot move to preparing/ready or cancel
    expect(canRolePerformTransition("staff", "placed", "confirmed")).toBe(true);
    expect(canRolePerformTransition("staff", "ready", "served")).toBe(true);
    expect(canRolePerformTransition("staff", "confirmed", "preparing")).toBe(false);
    expect(canRolePerformTransition("staff", "preparing", "ready")).toBe(false);
    expect(canRolePerformTransition("staff", "placed", "cancelled")).toBe(false);

    // Terminal states cannot transition
    expect(canRolePerformTransition("owner", "served", "cancelled")).toBe(false);
    expect(canRolePerformTransition("owner", "cancelled", "confirmed")).toBe(false);
  });

  it("validates list and transition payloads with Zod", () => {
    const validUuid = "10000000-0000-4000-8000-000000000001";
    expect(
      listKitchenOrdersSchema.safeParse({
        restaurantId: validUuid,
        statusFilter: "active",
      }).success,
    ).toBe(true);

    expect(
      transitionOrderStatusSchema.safeParse({
        restaurantId: validUuid,
        orderId: validUuid,
        newStatus: "preparing",
      }).success,
    ).toBe(true);

    expect(
      transitionOrderStatusSchema.safeParse({
        restaurantId: "bad-id",
        orderId: validUuid,
        newStatus: "preparing",
      }).success,
    ).toBe(false);
  });
});
