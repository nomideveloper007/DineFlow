import { beforeEach, describe, expect, it } from "vitest";
import { AuthorizationError, ConflictError, NotFoundError } from "@/lib/errors/app-error";
import { resetRateLimits } from "@/lib/security/rate-limit.server";
import type { GuestSessionRepository } from "@/modules/guest-sessions/guest-session.repository.server";
import type { GuestSessionContext } from "@/modules/guest-sessions/guest-session.types";
import type {
  CreateOrderAtomicInput,
  OrderRepository,
  OrderableMenuItemRecord,
} from "@/modules/orders/order.repository.server";
import {
  getCustomerMenu,
  getGuestOrderConfirmation,
  placeGuestOrder,
  validateCustomerCart,
} from "@/modules/orders/order.service.server";
import type {
  CustomerMenuCategoryView,
  CustomerMenuItemView,
  OrderConfirmationView,
} from "@/modules/orders/order.types";
import { GUEST_SESSION_COOKIE_NAME, hashOpaqueToken } from "@/modules/security/session-cookie.server";

const IDS = {
  restA: "10000000-0000-4000-8000-000000000001",
  branchA1: "20000000-0000-4000-8000-000000000001",
  branchA2: "20000000-0000-4000-8000-000000000002",
  tableA1: "30000000-0000-4000-8000-000000000001",
  restB: "10000000-0000-4000-8000-000000000002",
  branchB1: "20000000-0000-4000-8000-000000000003",
  tableB1: "30000000-0000-4000-8000-000000000002",
  catBurgers: "40000000-0000-4000-8000-000000000001",
  itemBurger: "50000000-0000-4000-8000-000000000001",
  itemPizza: "50000000-0000-4000-8000-000000000002",
  varSmall: "60000000-0000-4000-8000-000000000001",
  varLarge: "60000000-0000-4000-8000-000000000002",
  grpExtras: "70000000-0000-4000-8000-000000000001",
  optCheese: "80000000-0000-4000-8000-000000000001",
  optBacon: "80000000-0000-4000-8000-000000000002",
  sessA: "90000000-0000-4000-8000-000000000001",
  sessB: "90000000-0000-4000-8000-000000000002",
};

function makeCookieRequest(rawToken: string): Request {
  return new Request("http://localhost:5173/api/guest/orders", {
    headers: {
      cookie: `${GUEST_SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
      origin: "http://localhost:5173",
    },
  });
}

class InMemoryPhase4Harness {
  sessionsByHash = new Map<string, GuestSessionContext>();
  items = new Map<string, OrderableMenuItemRecord>();
  branchUnavailable = new Set<string>(); // `${branchId}:${itemId}`
  orders = new Map<string, { guestSessionId: string; idempotencyKey: string; view: OrderConfirmationView }>();
  orderCounter = 0;

  sessionRepo: GuestSessionRepository = {
    findBySessionTokenHash: async (hash) => this.sessionsByHash.get(hash) ?? null,
    findById: async (id) =>
      Array.from(this.sessionsByHash.values()).find((s) => s.id === id) ?? null,
    createSession: async () => {
      throw new Error("not used");
    },
    markExpired: async (id) => {
      for (const [k, s] of this.sessionsByHash.entries()) {
        if (s.id === id) this.sessionsByHash.set(k, { ...s, status: "expired" });
      }
    },
    touchActivity: async () => {},
    updateAfterVerification: async () => {
      throw new Error("not used");
    },
    recordVerificationAttempt: async () => {},
    countVerificationAttempts: async () => ({ total: 0, failed: 0 }),
    countRecentSessionsFromIp: async () => 0,
    countActiveSessionsOnTable: async () => 0,
    countRecentInvalidQrScansFromIp: async () => 0,
    recordSecurityEvent: async () => {},
    recordTableSessionEvent: async () => {},
  };

  orderRepo: OrderRepository = {
    getCustomerBranchMenu: async (restaurantId, branchId) => {
      const categories: CustomerMenuCategoryView[] = [
        { id: IDS.catBurgers, name: "Mains", description: null, imageUrl: null, sortOrder: 0 },
      ];
      const menuItems: CustomerMenuItemView[] = [];
      for (const rec of this.items.values()) {
        if (
          rec.restaurantId !== restaurantId ||
          !rec.isActive ||
          rec.archivedAt !== null ||
          !rec.categoryIsActive ||
          this.branchUnavailable.has(`${branchId}:${rec.id}`)
        ) {
          continue;
        }
        const activeVars = rec.variants.filter((v) => v.isActive && v.archivedAt === null);
        if (rec.pricingMode === "variant" && activeVars.length === 0) continue;
        menuItems.push({
          id: rec.id,
          categoryId: rec.categoryId,
          name: rec.name,
          shortDescription: rec.shortDescription,
          description: rec.description,
          imageUrl: rec.imageUrl,
          pricingMode: rec.pricingMode,
          basePrice: rec.basePrice,
          displayPrice:
            rec.pricingMode === "variant"
              ? Math.min(...activeVars.map((v) => v.price))
              : rec.basePrice,
          preparationTimeMinutes: rec.preparationTimeMinutes,
          dietaryLabels: rec.dietaryLabels,
          sortOrder: rec.sortOrder,
          variants: activeVars.map((v) => ({
            id: v.id,
            name: v.name,
            price: v.price,
            sortOrder: v.sortOrder,
          })),
          modifierGroups: rec.modifierGroups
            .filter((g) => g.isActive && g.archivedAt === null)
            .map((g) => ({
              id: g.id,
              name: g.name,
              selectionType: g.selectionType,
              minSelections: g.minSelections,
              maxSelections: g.maxSelections,
              isRequired: g.isRequired,
              sortOrder: g.sortOrder,
              options: g.options.filter((o) => o.isActive),
            })),
        });
      }
      return { categories, items: menuItems };
    },

    getOrderableMenuSnapshot: async (restaurantId, branchId, menuItemIds) => {
      const map = new Map<string, OrderableMenuItemRecord>();
      for (const id of menuItemIds) {
        const rec = this.items.get(id);
        if (!rec || rec.restaurantId !== restaurantId) continue;
        map.set(id, {
          ...rec,
          branchAvailable: !this.branchUnavailable.has(`${branchId}:${id}`),
        });
      }
      return map;
    },

    createOrderAtomic: async (input: CreateOrderAtomicInput) => {
      for (const existing of this.orders.values()) {
        if (
          existing.guestSessionId === input.guestSessionId &&
          existing.idempotencyKey === input.idempotencyKey
        ) {
          return { orderId: existing.view.id, deduplicated: true };
        }
      }

      this.orderCounter += 1;
      const orderId = `aaaaaaaa-0000-4000-8000-${String(this.orderCounter).padStart(12, "0")}`;
      const view: OrderConfirmationView = {
        id: orderId,
        orderNumber: input.orderNumber,
        status: "placed",
        paymentMethod: input.paymentMethod,
        paymentStatus: "pending",
        subtotal: input.subtotal,
        taxAmount: input.taxAmount,
        serviceCharge: input.serviceCharge,
        totalAmount: input.totalAmount,
        customerNote: input.customerNote,
        placedAt: new Date().toISOString(),
        restaurant: { name: "Spice Garden", slug: "spice-garden", logoUrl: null },
        branch: { name: "Main Branch", address: null },
        table: { tableNumber: "T1", displayName: "Table 1" },
        items: input.items.map((it, idx) => ({
          id: `bbbbbbbb-0000-4000-8000-${String(idx + 1).padStart(12, "0")}`,
          menuItemId: it.menu_item_id,
          itemName: it.item_name_snapshot,
          pricingMode: it.pricing_mode_snapshot,
          quantity: it.quantity,
          baseUnitPrice: it.base_unit_price,
          modifierUnitTotal: it.modifier_unit_total,
          unitPrice: it.unit_price,
          lineTotal: it.line_total,
          specialInstructions: it.special_instructions,
          variant: it.variant
            ? {
                itemVariantId: it.variant.item_variant_id,
                variantName: it.variant.variant_name_snapshot,
                unitPrice: it.variant.unit_price_snapshot,
              }
            : null,
          modifiers: it.modifiers.map((m) => ({
            modifierGroupId: m.modifier_group_id,
            modifierOptionId: m.modifier_option_id,
            groupName: m.group_name_snapshot,
            optionName: m.option_name_snapshot,
            additionalPrice: m.additional_price_snapshot,
          })),
        })),
      };

      this.orders.set(orderId, {
        guestSessionId: input.guestSessionId,
        idempotencyKey: input.idempotencyKey,
        view,
      });

      return { orderId, deduplicated: false };
    },

    findOrderConfirmationForSession: async (orderId, guestSessionId) => {
      const entry = this.orders.get(orderId);
      if (!entry || entry.guestSessionId !== guestSessionId) return null;
      return entry.view;
    },

    listOrdersForSession: async (guestSessionId) =>
      Array.from(this.orders.values())
        .filter((o) => o.guestSessionId === guestSessionId)
        .map((o) => o.view),
  };
}

describe("DineFlow Phase 4 — Customer Menu, Cart Validation, Order Creation & Tenant Security", () => {
  let harness: InMemoryPhase4Harness;
  const tokenA = "guest-session-token-tenant-a-1234567890";
  const tokenB = "guest-session-token-tenant-b-1234567890";

  beforeEach(() => {
    resetRateLimits();
    harness = new InMemoryPhase4Harness();

    const future = new Date(Date.now() + 60 * 60_000).toISOString();
    const nowIso = new Date().toISOString();

    harness.sessionsByHash.set(hashOpaqueToken(tokenA), {
      id: IDS.sessA,
      restaurantId: IDS.restA,
      branchId: IDS.branchA1,
      tableId: IDS.tableA1,
      qrTokenId: "qr-a",
      status: "active",
      verificationStatus: "verified",
      riskScore: 0,
      riskReasons: [],
      expiresAt: future,
      createdAt: nowIso,
      lastActivityAt: nowIso,
      decisionNote: null,
      restaurantName: "Spice Garden",
      restaurantSlug: "spice-garden",
      restaurantStatus: "active",
      restaurantOrderingEnabled: true,
      restaurantTaxRatePercent: 10,
      restaurantServiceChargePercent: 5,
      branchName: "Main Branch",
      branchAddress: null,
      branchLatitude: 31.5,
      branchLongitude: 74.3,
      branchGeofenceRadiusM: 100,
      branchTimezone: "UTC",
      branchStatus: "active",
      branchOrderingEnabled: true,
      tableNumber: "T1",
      tableDisplayName: "Table 1",
      tableCapacity: 4,
      tableStatus: "active",
    });

    harness.sessionsByHash.set(hashOpaqueToken(tokenB), {
      id: IDS.sessB,
      restaurantId: IDS.restB,
      branchId: IDS.branchB1,
      tableId: IDS.tableB1,
      qrTokenId: "qr-b",
      status: "active",
      verificationStatus: "verified",
      riskScore: 0,
      riskReasons: [],
      expiresAt: future,
      createdAt: nowIso,
      lastActivityAt: nowIso,
      decisionNote: null,
      restaurantName: "Ocean Breeze",
      restaurantSlug: "ocean-breeze",
      restaurantStatus: "active",
      restaurantOrderingEnabled: true,
      branchName: "Harbor Branch",
      branchAddress: null,
      branchLatitude: 31.5,
      branchLongitude: 74.3,
      branchGeofenceRadiusM: 100,
      branchTimezone: "UTC",
      branchStatus: "active",
      branchOrderingEnabled: true,
      tableNumber: "B1",
      tableDisplayName: "Booth 1",
      tableCapacity: 4,
      tableStatus: "active",
    });

    harness.items.set(IDS.itemBurger, {
      id: IDS.itemBurger,
      restaurantId: IDS.restA,
      categoryId: IDS.catBurgers,
      categoryIsActive: true,
      categoryArchivedAt: null,
      name: "Classic Burger",
      shortDescription: "Beef burger",
      description: null,
      imageUrl: null,
      pricingMode: "fixed",
      basePrice: 12.0,
      preparationTimeMinutes: 15,
      dietaryLabels: [],
      isActive: true,
      archivedAt: null,
      sortOrder: 0,
      branchAvailable: true,
      variants: [],
      modifierGroups: [
        {
          id: IDS.grpExtras,
          name: "Extras",
          selectionType: "multiple",
          minSelections: 0,
          maxSelections: 2,
          isRequired: false,
          isActive: true,
          archivedAt: null,
          sortOrder: 0,
          options: [
            { id: IDS.optCheese, name: "Cheese", additionalPrice: 1.5, isActive: true, sortOrder: 0 },
            { id: IDS.optBacon, name: "Bacon", additionalPrice: 2.5, isActive: true, sortOrder: 1 },
          ],
        },
      ],
    });

    harness.items.set(IDS.itemPizza, {
      id: IDS.itemPizza,
      restaurantId: IDS.restA,
      categoryId: IDS.catBurgers,
      categoryIsActive: true,
      categoryArchivedAt: null,
      name: "Margherita Pizza",
      shortDescription: "Stone baked",
      description: null,
      imageUrl: null,
      pricingMode: "variant",
      basePrice: 0,
      preparationTimeMinutes: 20,
      dietaryLabels: ["vegetarian"],
      isActive: true,
      archivedAt: null,
      sortOrder: 1,
      branchAvailable: true,
      variants: [
        { id: IDS.varSmall, name: "Small", price: 10, isActive: true, archivedAt: null, sortOrder: 0 },
        { id: IDS.varLarge, name: "Large", price: 16, isActive: true, archivedAt: null, sortOrder: 1 },
      ],
      modifierGroups: [],
    });
  });

  it("filters menu by verified branch availability and blocks disabled restaurant/branch ordering", async () => {
    harness.branchUnavailable.add(`${IDS.branchA1}:${IDS.itemPizza}`);
    const menu = await getCustomerMenu(makeCookieRequest(tokenA), {
      sessionRepo: harness.sessionRepo,
      orderRepo: harness.orderRepo,
    });
    expect(menu.items.map((i) => i.id)).toEqual([IDS.itemBurger]);

    // Disable branch ordering
    const sess = harness.sessionsByHash.get(hashOpaqueToken(tokenA))!;
    harness.sessionsByHash.set(hashOpaqueToken(tokenA), {
      ...sess,
      branchOrderingEnabled: false,
    });
    await expect(
      getCustomerMenu(makeCookieRequest(tokenA), {
        sessionRepo: harness.sessionRepo,
        orderRepo: harness.orderRepo,
      }),
    ).rejects.toThrow(AuthorizationError);
  });

  it("blocks unapproved, revoked, and expired guest sessions", async () => {
    const sess = harness.sessionsByHash.get(hashOpaqueToken(tokenA))!;

    for (const status of ["pending_verification", "pending_staff_approval", "revoked", "rejected"] as const) {
      harness.sessionsByHash.set(hashOpaqueToken(tokenA), { ...sess, status });
      await expect(
        getCustomerMenu(makeCookieRequest(tokenA), {
          sessionRepo: harness.sessionRepo,
          orderRepo: harness.orderRepo,
        }),
      ).rejects.toThrow(AuthorizationError);
    }

    harness.sessionsByHash.set(hashOpaqueToken(tokenA), {
      ...sess,
      status: "active",
      expiresAt: new Date(Date.now() - 10_000).toISOString(),
    });
    await expect(
      getCustomerMenu(makeCookieRequest(tokenA), {
        sessionRepo: harness.sessionRepo,
        orderRepo: harness.orderRepo,
      }),
    ).rejects.toThrow(AuthorizationError);
  });

  it("recalculates totals server-side, supports idempotent retries, and isolates orders per session", async () => {
    const order = await placeGuestOrder(
      makeCookieRequest(tokenA),
      {
        idempotencyKey: "df_ord_idempotency_key_001",
        paymentMethod: "cash_at_table",
        confirmedCashPayment: true,
        customerNote: "Extra napkins please",
        items: [
          {
            menuItemId: IDS.itemBurger,
            modifierOptionIds: [IDS.optCheese],
            quantity: 2,
          },
          {
            menuItemId: IDS.itemPizza,
            variantId: IDS.varLarge,
            modifierOptionIds: [],
            quantity: 1,
          },
        ],
      },
      { sessionRepo: harness.sessionRepo, orderRepo: harness.orderRepo },
    );

    // 2 * (12 + 1.5) + 1 * 16 = 27 + 16 = 43.00; tax 10% = 4.30; service 5% = 2.15; total = 49.45
    expect(order.subtotal).toBe(43);
    expect(order.taxAmount).toBe(4.3);
    expect(order.serviceCharge).toBe(2.15);
    expect(order.totalAmount).toBe(49.45);
    expect(order.deduplicated).toBe(false);

    // Retry with same idempotencyKey -> deduplicated, no duplicate order
    const retry = await placeGuestOrder(
      makeCookieRequest(tokenA),
      {
        idempotencyKey: "df_ord_idempotency_key_001",
        paymentMethod: "cash_at_table",
        confirmedCashPayment: true,
        items: [
          {
            menuItemId: IDS.itemBurger,
            modifierOptionIds: [IDS.optCheese],
            quantity: 2,
          },
        ],
      },
      { sessionRepo: harness.sessionRepo, orderRepo: harness.orderRepo },
    );
    expect(retry.id).toBe(order.id);
    expect(retry.deduplicated).toBe(true);
    expect(harness.orders.size).toBe(1);

    // Tenant B cannot view Tenant A's order (prevents order ID enumeration)
    await expect(
      getGuestOrderConfirmation(makeCookieRequest(tokenB), order.id, {
        sessionRepo: harness.sessionRepo,
        orderRepo: harness.orderRepo,
      }),
    ).rejects.toThrow(NotFoundError);
  });

  it("detects stale prices and deactivated variants/modifiers during cart validation and checkout", async () => {
    const staleCheck = await validateCustomerCart(
      makeCookieRequest(tokenA),
      {
        items: [
          {
            menuItemId: IDS.itemBurger,
            modifierOptionIds: [],
            quantity: 1,
            expectedUnitPrice: 9.0, // DB is 12.00
          },
        ],
      },
      { sessionRepo: harness.sessionRepo, orderRepo: harness.orderRepo },
    );
    expect(staleCheck.valid).toBe(false);
    expect(staleCheck.issues[0]?.code).toBe("PRICE_CHANGED");

    // Deactivate Large variant before checkout
    const pizza = harness.items.get(IDS.itemPizza)!;
    pizza.variants[1]!.isActive = false;

    await expect(
      placeGuestOrder(
        makeCookieRequest(tokenA),
        {
          idempotencyKey: "df_ord_idempotency_key_002",
          paymentMethod: "cash_at_counter",
          confirmedCashPayment: true,
          items: [
            {
              menuItemId: IDS.itemPizza,
              variantId: IDS.varLarge,
              quantity: 1,
            },
          ],
        },
        { sessionRepo: harness.sessionRepo, orderRepo: harness.orderRepo },
      ),
    ).rejects.toThrow(ConflictError);
  });
});
