import { beforeEach, describe, expect, it } from "vitest";
import { AuthorizationError, ConflictError, ValidationError } from "@/lib/errors/app-error";
import { resetRateLimits } from "@/lib/security/rate-limit.server";
import { acceptInvitation } from "@/modules/invitations/invitation.service.server";
import type { KitchenRepository } from "@/modules/kitchen/kitchen.repository.server";
import {
  getKitchenOrderDetail,
  listKitchenOrders,
  transitionKitchenOrderStatus,
} from "@/modules/kitchen/kitchen.service.server";
import type { KitchenOrderView, OrderStatusHistoryEntry } from "@/modules/kitchen/kitchen.types";
import { createRestaurant } from "@/modules/restaurants/restaurant.service.server";
import type { OrderStatus } from "@/types/domain";
import { InMemoryPhase3Harness } from "../helpers/in-memory-phase3";

class InMemoryPhase5KitchenRepo implements KitchenRepository {
  orders = new Map<string, KitchenOrderView>();
  history = new Map<string, OrderStatusHistoryEntry[]>();

  seedOrder(order: KitchenOrderView) {
    this.orders.set(order.id, order);
    this.history.set(order.id, []);
  }

  async listOrders(input: {
    restaurantId: string;
    branchId: string | null;
    statusFilter: string;
    search: string | null;
    limit: number;
    offset: number;
  }) {
    const allForScope = Array.from(this.orders.values()).filter(
      (o) =>
        o.restaurantId === input.restaurantId &&
        (!input.branchId || o.branchId === input.branchId),
    );

    const counts = { placed: 0, confirmed: 0, preparing: 0, ready: 0, served: 0, cancelled: 0 };
    for (const o of allForScope) {
      counts[o.status] += 1;
    }

    const filtered = allForScope.filter((o) => {
      if (input.statusFilter === "active") {
        if (!["placed", "confirmed", "preparing", "ready"].includes(o.status)) return false;
      } else if (input.statusFilter !== "all" && o.status !== input.statusFilter) {
        return false;
      }
      if (input.search && !o.orderNumber.toLowerCase().includes(input.search.toLowerCase())) {
        return false;
      }
      return true;
    });

    const sliced = filtered.slice(input.offset, input.offset + input.limit);
    return {
      orders: sliced,
      counts,
      hasMore: filtered.length > input.offset + input.limit,
    };
  }

  async findOrderById(restaurantId: string, orderId: string) {
    const order = this.orders.get(orderId);
    if (!order || order.restaurantId !== restaurantId) return null;
    return order;
  }

  async listOrderStatusHistory(restaurantId: string, orderId: string) {
    const order = this.orders.get(orderId);
    if (!order || order.restaurantId !== restaurantId) return [];
    return this.history.get(orderId) ?? [];
  }

  async transitionOrderStatusAtomic(input: {
    restaurantId: string;
    orderId: string;
    actorId: string;
    newStatus: OrderStatus;
    expectedCurrentStatus?: OrderStatus | null | undefined;
    reason?: string | null | undefined;
  }) {
    const order = this.orders.get(input.orderId);
    if (!order || order.restaurantId !== input.restaurantId) {
      throw new Error("ORDER_NOT_FOUND");
    }
    if (input.expectedCurrentStatus && order.status !== input.expectedCurrentStatus) {
      throw new ConflictError("Order status was already updated by another staff member.");
    }

    const previousStatus = order.status;
    const updatedAt = new Date().toISOString();
    this.orders.set(order.id, { ...order, status: input.newStatus, updatedAt });

    const list = this.history.get(order.id) ?? [];
    list.unshift({
      id: `hist-${list.length + 1}`,
      orderId: order.id,
      previousStatus,
      newStatus: input.newStatus,
      changedBy: input.actorId,
      changedByName: "Staff User",
      reason: input.reason ?? null,
      createdAt: updatedAt,
    });
    this.history.set(order.id, list);

    return {
      orderId: order.id,
      previousStatus,
      newStatus: input.newStatus,
      updatedAt,
    };
  }
}

describe("DineFlow Phase 5 — Kitchen Dashboard, Lifecycle, Audit Trail & Tenant Isolation", () => {
  let p3: InMemoryPhase3Harness;
  let kitchenRepo: InMemoryPhase5KitchenRepo;
  let kitchenA: ReturnType<InMemoryPhase3Harness["base"]["registerUser"]>;
  let staffA: ReturnType<InMemoryPhase3Harness["base"]["registerUser"]>;
  let kitchenB: ReturnType<InMemoryPhase3Harness["base"]["registerUser"]>;
  let tenantA: { restaurantId: string; branchId: string };
  let tenantB: { restaurantId: string; branchId: string };
  const orderAId = "aaaaaaaa-0000-4000-8000-000000000001";
  const orderBId = "bbbbbbbb-0000-4000-8000-000000000001";

  beforeEach(async () => {
    resetRateLimits();
    p3 = new InMemoryPhase3Harness();
    kitchenRepo = new InMemoryPhase5KitchenRepo();

    const superAdmin = p3.base.registerUser({
      email: "superadmin@dineflow.io",
      fullName: "Platform Admin",
      isPlatformAdmin: true,
    });
    const ownerA = p3.base.registerUser({ email: "owner-a@spice.com", fullName: "Owner A" });
    kitchenA = p3.base.registerUser({ email: "kitchen-a@spice.com", fullName: "Chef A" });
    staffA = p3.base.registerUser({ email: "staff-a@spice.com", fullName: "Server A" });
    const ownerB = p3.base.registerUser({ email: "owner-b@ocean.com", fullName: "Owner B" });
    kitchenB = p3.base.registerUser({ email: "kitchen-b@ocean.com", fullName: "Chef B" });

    const resA = await createRestaurant(
      superAdmin.request(),
      {
        name: "Spice Garden",
        slug: "spice-garden",
        email: "contact@spice.com",
        phone: "+92 21 35870000",
        address: "Clifton, Karachi",
        ownerEmail: "owner-a@spice.com",
        branchName: "Main Branch",
        branchAddress: "Block 4",
        latitude: 31.5,
        longitude: 74.3,
        geofenceRadiusM: 100,
        timezone: "UTC",
      },
      {
        authRepo: p3.base.authRepo,
        restaurantRepo: p3.base.restaurantRepo,
        sendEmail: p3.base.sendEmail,
      },
    );
    const tokenA = new URL(resA.emailDelivery.inviteUrl).searchParams.get("token")!;
    await acceptInvitation(
      ownerA.request(),
      { token: tokenA },
      { authRepo: p3.base.authRepo, invitationRepo: p3.base.invitationRepo },
    );

    const resB = await createRestaurant(
      superAdmin.request(),
      {
        name: "Ocean Breeze",
        slug: "ocean-breeze",
        email: "contact@ocean.com",
        phone: "+92 21 35871111",
        address: "DHA, Karachi",
        ownerEmail: "owner-b@ocean.com",
        branchName: "Harbor Branch",
        branchAddress: "Phase 6",
        latitude: 31.5,
        longitude: 74.3,
        geofenceRadiusM: 100,
        timezone: "UTC",
      },
      {
        authRepo: p3.base.authRepo,
        restaurantRepo: p3.base.restaurantRepo,
        sendEmail: p3.base.sendEmail,
      },
    );
    const tokenB = new URL(resB.emailDelivery.inviteUrl).searchParams.get("token")!;
    await acceptInvitation(
      ownerB.request(),
      { token: tokenB },
      { authRepo: p3.base.authRepo, invitationRepo: p3.base.invitationRepo },
    );

    tenantA = { restaurantId: resA.restaurantId, branchId: resA.branchId };
    tenantB = { restaurantId: resB.restaurantId, branchId: resB.branchId };

    p3.base.memberships.push(
      {
        id: "mem-kitchen-a",
        restaurantId: tenantA.restaurantId,
        userId: kitchenA.user.id,
        role: "kitchen",
        status: "active",
        createdAt: new Date().toISOString(),
      },
      {
        id: "mem-staff-a",
        restaurantId: tenantA.restaurantId,
        userId: staffA.user.id,
        role: "staff",
        status: "active",
        createdAt: new Date().toISOString(),
      },
      {
        id: "mem-kitchen-b",
        restaurantId: tenantB.restaurantId,
        userId: kitchenB.user.id,
        role: "kitchen",
        status: "active",
        createdAt: new Date().toISOString(),
      },
    );

    const now = new Date().toISOString();
    kitchenRepo.seedOrder({
      id: orderAId,
      restaurantId: tenantA.restaurantId,
      branchId: tenantA.branchId,
      branchName: "Main Branch",
      tableId: "table-a1",
      tableNumber: "T1",
      tableDisplayName: "Table 1",
      orderNumber: "DF-20261223-AAA111",
      status: "placed",
      paymentMethod: "cash_at_table",
      paymentStatus: "pending",
      totalAmount: 1450,
      customerNote: "Serve hot",
      placedAt: now,
      updatedAt: now,
      items: [
        {
          id: "oi-1",
          menuItemId: "mi-1",
          itemName: "Zinger Burger",
          pricingMode: "fixed",
          quantity: 2,
          specialInstructions: "Extra spicy",
          variantName: null,
          modifiers: [{ groupName: "Add-ons", optionName: "Cheese" }],
        },
      ],
    });

    kitchenRepo.seedOrder({
      id: orderBId,
      restaurantId: tenantB.restaurantId,
      branchId: tenantB.branchId,
      branchName: "Harbor Branch",
      tableId: "table-b1",
      tableNumber: "B1",
      tableDisplayName: "Booth 1",
      orderNumber: "DF-20261223-BBB222",
      status: "placed",
      paymentMethod: "cash_at_counter",
      paymentStatus: "pending",
      totalAmount: 900,
      customerNote: null,
      placedAt: now,
      updatedAt: now,
      items: [],
    });
  });

  it("completes full order lifecycle (placed -> confirmed -> preparing -> ready -> served) with audit history", async () => {
    const deps = { authRepo: p3.base.authRepo, kitchenRepo };

    const confirmed = await transitionKitchenOrderStatus(
      kitchenA.request(),
      { restaurantId: tenantA.restaurantId, orderId: orderAId, newStatus: "confirmed" },
      deps,
    );
    expect(confirmed.order.status).toBe("confirmed");

    const preparing = await transitionKitchenOrderStatus(
      kitchenA.request(),
      { restaurantId: tenantA.restaurantId, orderId: orderAId, newStatus: "preparing" },
      deps,
    );
    expect(preparing.order.status).toBe("preparing");

    const ready = await transitionKitchenOrderStatus(
      kitchenA.request(),
      { restaurantId: tenantA.restaurantId, orderId: orderAId, newStatus: "ready" },
      deps,
    );
    expect(ready.order.status).toBe("ready");

    // Server/staff marks ready order as served
    const served = await transitionKitchenOrderStatus(
      staffA.request(),
      { restaurantId: tenantA.restaurantId, orderId: orderAId, newStatus: "served" },
      deps,
    );
    expect(served.order.status).toBe("served");
    expect(served.history).toHaveLength(4);
    expect(served.history[0]?.previousStatus).toBe("ready");
    expect(served.history[0]?.newStatus).toBe("served");

    // Terminal state cannot transition further
    await expect(
      transitionKitchenOrderStatus(
        kitchenA.request(),
        { restaurantId: tenantA.restaurantId, orderId: orderAId, newStatus: "cancelled" },
        deps,
      ),
    ).rejects.toThrow(ValidationError);
  });

  it("blocks unauthorized staff transitions, cross-tenant access, and cross-branch queries", async () => {
    const deps = { authRepo: p3.base.authRepo, kitchenRepo };

    // Confirm first
    await transitionKitchenOrderStatus(
      staffA.request(),
      { restaurantId: tenantA.restaurantId, orderId: orderAId, newStatus: "confirmed" },
      deps,
    );

    // Staff cannot move to preparing
    await expect(
      transitionKitchenOrderStatus(
        staffA.request(),
        { restaurantId: tenantA.restaurantId, orderId: orderAId, newStatus: "preparing" },
        deps,
      ),
    ).rejects.toThrow(AuthorizationError);

    // Kitchen B cannot list or update Restaurant A orders
    await expect(
      listKitchenOrders(kitchenB.request(), { restaurantId: tenantA.restaurantId }, deps),
    ).rejects.toThrow(AuthorizationError);

    await expect(
      transitionKitchenOrderStatus(
        kitchenB.request(),
        { restaurantId: tenantA.restaurantId, orderId: orderAId, newStatus: "preparing" },
        deps,
      ),
    ).rejects.toThrow(AuthorizationError);

    // Restaurant A cannot query using Restaurant B's branchId
    await expect(
      listKitchenOrders(
        kitchenA.request(),
        { restaurantId: tenantA.restaurantId, branchId: tenantB.branchId },
        deps,
      ),
    ).rejects.toThrow(AuthorizationError);
  });

  it("records cancellation reasons and prevents concurrent conflicting updates", async () => {
    const deps = { authRepo: p3.base.authRepo, kitchenRepo };

    // Concurrent stale expectedCurrentStatus check
    await transitionKitchenOrderStatus(
      kitchenA.request(),
      { restaurantId: tenantA.restaurantId, orderId: orderAId, newStatus: "confirmed" },
      deps,
    );

    await expect(
      transitionKitchenOrderStatus(
        kitchenA.request(),
        {
          restaurantId: tenantA.restaurantId,
          orderId: orderAId,
          newStatus: "preparing",
          expectedCurrentStatus: "placed",
        },
        deps,
      ),
    ).rejects.toThrow(ConflictError);

    const cancelled = await transitionKitchenOrderStatus(
      kitchenA.request(),
      {
        restaurantId: tenantA.restaurantId,
        orderId: orderAId,
        newStatus: "cancelled",
        reason: "Out of burger buns",
      },
      deps,
    );
    expect(cancelled.order.status).toBe("cancelled");

    const detail = await getKitchenOrderDetail(
      kitchenA.request(),
      { restaurantId: tenantA.restaurantId, orderId: orderAId },
      deps,
    );
    expect(detail.history[0]?.reason).toBe("Out of burger buns");
  });
});
