import { describe, expect, it } from "vitest";
import {
  calculateItemPricingCents,
  calculateOrderTotals,
  validateModifierSelections,
} from "@/modules/orders/order-pricing";
import {
  canTransitionOrderStatus,
  createGuestOrderSchema,
  orderItemInputSchema,
} from "@/modules/orders/order.schema";

describe("DineFlow Phase 4 — Order Pricing, Selection Rules & Validation", () => {
  it("calculates item unit and line totals in integer cents without floating-point drift", () => {
    const pricing = calculateItemPricingCents({
      baseUnitPrice: 19.99,
      modifierUnitTotalCents: 150 + 75, // $2.25
      quantity: 3,
    });

    expect(pricing.baseUnitPriceCents).toBe(1999);
    expect(pricing.modifierUnitTotalCents).toBe(225);
    expect(pricing.unitPriceCents).toBe(2224);
    expect(pricing.lineTotalCents).toBe(6672);
  });

  it("computes subtotal, tax, service charge, and total accurately", () => {
    const summary = calculateOrderTotals({
      lineTotalCentsList: [1550, 2450], // $40.00
      taxRatePercent: 8.5, // $3.40
      serviceChargePercent: 10, // $4.00
    });

    expect(summary.subtotal).toBe(40);
    expect(summary.taxAmount).toBe(3.4);
    expect(summary.serviceCharge).toBe(4);
    expect(summary.totalAmount).toBe(47.4);
  });

  it("enforces required, min, max, single-select, and active-only modifier rules", () => {
    const groups = [
      {
        id: "g-crust",
        name: "Crust Type",
        selectionType: "single" as const,
        minSelections: 1,
        maxSelections: 1,
        isRequired: true,
        isActive: true,
        options: [
          { id: "opt-thin", name: "Thin", additionalPrice: 0, isActive: true },
          { id: "opt-stuffed", name: "Stuffed", additionalPrice: 3.5, isActive: true },
        ],
      },
      {
        id: "g-toppings",
        name: "Extra Toppings",
        selectionType: "multiple" as const,
        minSelections: 0,
        maxSelections: 2,
        isRequired: false,
        isActive: true,
        options: [
          { id: "opt-cheese", name: "Extra Cheese", additionalPrice: 1.5, isActive: true },
          { id: "opt-olives", name: "Olives", additionalPrice: 1.0, isActive: true },
          { id: "opt-truffle", name: "Truffle", additionalPrice: 4.0, isActive: false },
        ],
      },
    ];

    // Missing required group
    const missingReq = validateModifierSelections(groups, ["opt-cheese"]);
    expect(missingReq.valid).toBe(false);
    expect(missingReq.errors[0]).toContain("Crust Type");

    // Inactive option selected
    const inactiveOpt = validateModifierSelections(groups, ["opt-thin", "opt-truffle"]);
    expect(inactiveOpt.valid).toBe(false);

    // Single-select group with 2 options
    const tooManySingle = validateModifierSelections(groups, ["opt-thin", "opt-stuffed"]);
    expect(tooManySingle.valid).toBe(false);

    // Valid selection
    const valid = validateModifierSelections(groups, ["opt-stuffed", "opt-cheese", "opt-olives"]);
    expect(valid.valid).toBe(true);
    expect(valid.modifierUnitTotalCents).toBe(600);
    expect(valid.selectedModifiers).toHaveLength(3);
  });

  it("rejects negative, zero, and excessive quantities", () => {
    const validId = "00000000-0000-4000-8000-000000000001";
    expect(
      orderItemInputSchema.safeParse({ menuItemId: validId, quantity: 0 }).success,
    ).toBe(false);
    expect(
      orderItemInputSchema.safeParse({ menuItemId: validId, quantity: -2 }).success,
    ).toBe(false);
    expect(
      orderItemInputSchema.safeParse({ menuItemId: validId, quantity: 51 }).success,
    ).toBe(false);
    expect(
      orderItemInputSchema.safeParse({ menuItemId: validId, quantity: 5 }).success,
    ).toBe(true);
  });

  it("requires explicit cash payment confirmation and valid idempotency key", () => {
    const validId = "00000000-0000-4000-8000-000000000001";
    const missingConfirm = createGuestOrderSchema.safeParse({
      idempotencyKey: "df_ord_1234567890abcdef",
      paymentMethod: "cash_at_table",
      confirmedCashPayment: false,
      items: [{ menuItemId: validId, quantity: 1 }],
    });
    expect(missingConfirm.success).toBe(false);

    const validOrder = createGuestOrderSchema.safeParse({
      idempotencyKey: "df_ord_1234567890abcdef",
      paymentMethod: "cash_at_counter",
      confirmedCashPayment: true,
      items: [{ menuItemId: validId, quantity: 2 }],
    });
    expect(validOrder.success).toBe(true);
  });

  it("validates Phase 5-ready order status transitions", () => {
    expect(canTransitionOrderStatus("placed", "confirmed")).toBe(true);
    expect(canTransitionOrderStatus("placed", "cancelled")).toBe(true);
    expect(canTransitionOrderStatus("placed", "served")).toBe(false);
    expect(canTransitionOrderStatus("ready", "served")).toBe(true);
    expect(canTransitionOrderStatus("served", "cancelled")).toBe(false);
    expect(canTransitionOrderStatus("cancelled", "confirmed")).toBe(false);
  });
});
