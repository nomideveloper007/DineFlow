import { describe, expect, it } from "vitest";
import { calculateCashChange, validateRefundBounds } from "@/modules/payments/payment-math";
import {
  collectCashPaymentSchema,
  refundCashPaymentSchema,
} from "@/modules/payments/payment.schema";

describe("DineFlow Phase 6 — Cash Payment Math & Schema Validation", () => {
  it("calculates exact change in integer cents without floating-point drift", () => {
    const exact = calculateCashChange({ payableTotal: 1450.5, amountReceived: 1450.5 });
    expect(exact.sufficient).toBe(true);
    expect(exact.changeAmount).toBe(0);

    const overpaid = calculateCashChange({ payableTotal: 1234.55, amountReceived: 2000 });
    expect(overpaid.sufficient).toBe(true);
    expect(overpaid.changeAmount).toBe(765.45);

    const short = calculateCashChange({ payableTotal: 500, amountReceived: 499.99 });
    expect(short.sufficient).toBe(false);
    expect(short.changeAmount).toBe(0);
  });

  it("validates partial and full refund bounds", () => {
    const partial = validateRefundBounds({
      originalAmount: 1000,
      alreadyRefunded: 0,
      requestedRefund: 400,
    });
    expect(partial.valid).toBe(true);
    expect(partial.resultingStatus).toBe("partially_refunded");
    expect(partial.newRefundedTotal).toBe(400);

    const remainder = validateRefundBounds({
      originalAmount: 1000,
      alreadyRefunded: 400,
      requestedRefund: 600,
    });
    expect(remainder.valid).toBe(true);
    expect(remainder.resultingStatus).toBe("refunded");

    const overRefund = validateRefundBounds({
      originalAmount: 1000,
      alreadyRefunded: 400,
      requestedRefund: 600.01,
    });
    expect(overRefund.valid).toBe(false);
  });

  it("rejects negative cash amounts and missing refund reasons", () => {
    const id = "10000000-0000-4000-8000-000000000001";

    expect(
      collectCashPaymentSchema.safeParse({
        restaurantId: id,
        orderId: id,
        idempotencyKey: "df_pay_1234567890abcdef",
        paymentMethod: "cash_at_table",
        amountReceived: -50,
      }).success,
    ).toBe(false);

    expect(
      refundCashPaymentSchema.safeParse({
        restaurantId: id,
        paymentId: id,
        refundAmount: 100,
        reason: "no",
      }).success,
    ).toBe(false);

    expect(
      refundCashPaymentSchema.safeParse({
        restaurantId: id,
        paymentId: id,
        refundAmount: 100,
        reason: "Customer returned cold dish",
      }).success,
    ).toBe(true);
  });
});
