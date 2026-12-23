import { beforeEach, describe, expect, it } from "vitest";
import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors/app-error";
import { resetRateLimits } from "@/lib/security/rate-limit.server";
import { acceptInvitation } from "@/modules/invitations/invitation.service.server";
import { calculateCashChange, validateRefundBounds } from "@/modules/payments/payment-math";
import type { PaymentRepository } from "@/modules/payments/payment.repository.server";
import {
  collectCashPayment,
  getDigitalReceipt,
  listPaymentHistory,
  refundCashPayment,
} from "@/modules/payments/payment.service.server";
import type {
  PaymentRecordView,
  PaymentTransactionView,
  UnpaidOrderView,
} from "@/modules/payments/payment.types";
import { createRestaurant } from "@/modules/restaurants/restaurant.service.server";
import type { OrderPaymentMethod } from "@/types/domain";
import { InMemoryPhase3Harness } from "../helpers/in-memory-phase3";

class InMemoryPhase6PaymentRepo implements PaymentRepository {
  orders = new Map<string, UnpaidOrderView>();
  payments = new Map<string, PaymentRecordView>();
  idempotencyIndex = new Map<string, string>(); // `${restaurantId}:${key}` -> paymentId
  transactions = new Map<string, PaymentTransactionView[]>();
  paySeq = 0;
  txSeq = 0;

  seedOrder(order: UnpaidOrderView) {
    this.orders.set(order.id, order);
  }

  async listUnpaidOrders(input: {
    restaurantId: string;
    branchId: string | null;
    paymentMethod: OrderPaymentMethod | null;
    tableNumber: string | null;
    date: string | null;
    search: string | null;
    limit: number;
    offset: number;
  }) {
    const orders = Array.from(this.orders.values()).filter(
      (o) =>
        o.restaurantId === input.restaurantId &&
        o.paymentStatus === "pending" &&
        o.orderStatus !== "cancelled" &&
        (!input.branchId || o.branchId === input.branchId) &&
        (!input.paymentMethod || o.paymentMethod === input.paymentMethod),
    );
    return { orders, hasMore: false };
  }

  async findOrderForPayment(restaurantId: string, orderId: string) {
    const o = this.orders.get(orderId);
    if (!o || o.restaurantId !== restaurantId) return null;
    return o;
  }

  async collectCashPaymentAtomic(input: {
    restaurantId: string;
    orderId: string;
    actorId: string;
    idempotencyKey: string;
    receiptNumber: string;
    paymentMethod: OrderPaymentMethod;
    amountReceived: number;
  }) {
    const idemKey = `${input.restaurantId}:${input.idempotencyKey}`;
    const existingId = this.idempotencyIndex.get(idemKey);
    if (existingId) {
      return { paymentId: existingId, deduplicated: true };
    }

    const order = this.orders.get(input.orderId);
    if (!order || order.restaurantId !== input.restaurantId) {
      throw new NotFoundError("Order not found.");
    }
    if (order.orderStatus === "cancelled") {
      throw new ValidationError("Cancelled orders cannot be paid.");
    }
    if (order.paymentStatus !== "pending") {
      throw new ConflictError("This order has already been paid.");
    }

    const calc = calculateCashChange({
      payableTotal: order.totalAmount,
      amountReceived: input.amountReceived,
    });
    if (!calc.sufficient) {
      throw new ValidationError("Insufficient cash received.");
    }

    this.paySeq += 1;
    const paymentId = `cccccccc-0000-4000-8000-${String(this.paySeq).padStart(12, "0")}`;
    const now = new Date().toISOString();

    const record: PaymentRecordView = {
      id: paymentId,
      restaurantId: input.restaurantId,
      branchId: order.branchId,
      branchName: order.branchName,
      orderId: order.id,
      orderNumber: order.orderNumber,
      tableNumber: order.tableNumber,
      tableDisplayName: order.tableDisplayName,
      receiptNumber: input.receiptNumber,
      paymentMethod: input.paymentMethod,
      amount: order.totalAmount,
      amountReceived: input.amountReceived,
      changeAmount: calc.changeAmount,
      refundedAmount: 0,
      paymentStatus: "paid",
      receivedBy: input.actorId,
      receivedByName: "Staff",
      receivedAt: now,
      refundedBy: null,
      refundedByName: null,
      refundedAt: null,
      refundReason: null,
    };

    this.payments.set(paymentId, record);
    this.idempotencyIndex.set(idemKey, paymentId);
    this.orders.set(order.id, { ...order, paymentStatus: "paid", paymentMethod: input.paymentMethod });

    this.txSeq += 1;
    this.transactions.set(paymentId, [
      {
        id: `tx-${this.txSeq}`,
        paymentId,
        orderId: order.id,
        transactionType: "collection",
        amount: order.totalAmount,
        amountReceived: input.amountReceived,
        changeAmount: calc.changeAmount,
        paymentMethod: input.paymentMethod,
        performedBy: input.actorId,
        performedByName: "Staff",
        reason: null,
        createdAt: now,
      },
    ]);

    return { paymentId, deduplicated: false };
  }

  async findPaymentById(restaurantId: string, paymentId: string) {
    const p = this.payments.get(paymentId);
    if (!p || p.restaurantId !== restaurantId) return null;
    return p;
  }

  async listPaymentHistory(input: { restaurantId: string }) {
    const payments = Array.from(this.payments.values()).filter(
      (p) => p.restaurantId === input.restaurantId,
    );
    return { payments, hasMore: false };
  }

  async getDigitalReceipt(restaurantId: string, paymentId: string) {
    const payment = await this.findPaymentById(restaurantId, paymentId);
    if (!payment) return null;
    const order = this.orders.get(payment.orderId)!;
    return {
      payment,
      restaurant: {
        name: "Spice Garden",
        slug: "spice-garden",
        logoUrl: null,
        address: "Clifton",
        phone: "+92 21 35870000",
      },
      branch: { name: payment.branchName, address: "Block 4" },
      order: {
        orderNumber: order.orderNumber,
        placedAt: order.placedAt,
        subtotal: order.subtotal,
        taxAmount: order.taxAmount,
        serviceCharge: order.serviceCharge,
        totalAmount: order.totalAmount,
        customerNote: order.customerNote,
      },
      items: order.items,
      transactions: this.transactions.get(paymentId) ?? [],
    };
  }

  async refundCashPaymentAtomic(input: {
    restaurantId: string;
    paymentId: string;
    actorId: string;
    refundAmount: number;
    reason: string;
  }) {
    const p = await this.findPaymentById(input.restaurantId, input.paymentId);
    if (!p) throw new NotFoundError("Payment not found.");

    const bounds = validateRefundBounds({
      originalAmount: p.amount,
      alreadyRefunded: p.refundedAmount,
      requestedRefund: input.refundAmount,
    });
    if (!bounds.valid) {
      throw new ValidationError("Invalid refund amount.");
    }

    const now = new Date().toISOString();
    this.payments.set(p.id, {
      ...p,
      refundedAmount: bounds.newRefundedTotal,
      paymentStatus: bounds.resultingStatus,
      refundedBy: input.actorId,
      refundedByName: "Owner",
      refundedAt: now,
      refundReason: input.reason,
    });

    const order = this.orders.get(p.orderId)!;
    this.orders.set(p.orderId, { ...order, paymentStatus: bounds.resultingStatus });

    this.txSeq += 1;
    const list = this.transactions.get(p.id) ?? [];
    list.unshift({
      id: `tx-${this.txSeq}`,
      paymentId: p.id,
      orderId: p.orderId,
      transactionType: "cash_refund",
      amount: input.refundAmount,
      amountReceived: null,
      changeAmount: null,
      paymentMethod: p.paymentMethod,
      performedBy: input.actorId,
      performedByName: "Owner",
      reason: input.reason,
      createdAt: now,
    });
    this.transactions.set(p.id, list);

    return {
      paymentId: p.id,
      newPaymentStatus: bounds.resultingStatus,
      totalRefunded: bounds.newRefundedTotal,
    };
  }
}

describe("DineFlow Phase 6 — Cash Payments, Digital Receipts, Refunds & Security", () => {
  let p3: InMemoryPhase3Harness;
  let paymentRepo: InMemoryPhase6PaymentRepo;
  let ownerA: ReturnType<InMemoryPhase3Harness["base"]["registerUser"]>;
  let staffA: ReturnType<InMemoryPhase3Harness["base"]["registerUser"]>;
  let kitchenA: ReturnType<InMemoryPhase3Harness["base"]["registerUser"]>;
  let ownerB: ReturnType<InMemoryPhase3Harness["base"]["registerUser"]>;
  let tenantA: { restaurantId: string; branchId: string };
  let tenantB: { restaurantId: string; branchId: string };
  const orderAId = "aaaaaaaa-0000-4000-8000-000000000001";
  const cancelledOrderId = "aaaaaaaa-0000-4000-8000-000000000002";

  beforeEach(async () => {
    resetRateLimits();
    p3 = new InMemoryPhase3Harness();
    paymentRepo = new InMemoryPhase6PaymentRepo();

    const superAdmin = p3.base.registerUser({
      email: "superadmin@dineflow.io",
      fullName: "Platform Admin",
      isPlatformAdmin: true,
    });
    ownerA = p3.base.registerUser({ email: "owner-a@spice.com", fullName: "Owner A" });
    staffA = p3.base.registerUser({ email: "staff-a@spice.com", fullName: "Server A" });
    kitchenA = p3.base.registerUser({ email: "kitchen-a@spice.com", fullName: "Chef A" });
    ownerB = p3.base.registerUser({ email: "owner-b@ocean.com", fullName: "Owner B" });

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
        id: "mem-staff-a",
        restaurantId: tenantA.restaurantId,
        userId: staffA.user.id,
        role: "staff",
        status: "active",
        createdAt: new Date().toISOString(),
      },
      {
        id: "mem-kitchen-a",
        restaurantId: tenantA.restaurantId,
        userId: kitchenA.user.id,
        role: "kitchen",
        status: "active",
        createdAt: new Date().toISOString(),
      },
    );

    const now = new Date().toISOString();
    paymentRepo.seedOrder({
      id: orderAId,
      restaurantId: tenantA.restaurantId,
      branchId: tenantA.branchId,
      branchName: "Main Branch",
      tableId: "table-1",
      tableNumber: "T1",
      tableDisplayName: "Table 1",
      orderNumber: "DF-20261223-PAY001",
      orderStatus: "served",
      paymentMethod: "cash_at_table",
      paymentStatus: "pending",
      subtotal: 1200,
      taxAmount: 120,
      serviceCharge: 60,
      totalAmount: 1380,
      customerNote: null,
      placedAt: now,
      items: [
        {
          id: "oi-1",
          itemName: "Cheez Burger",
          quantity: 2,
          baseUnitPrice: 600,
          modifierUnitTotal: 0,
          unitPrice: 600,
          lineTotal: 1200,
          specialInstructions: null,
          variantName: null,
          modifiers: [],
        },
      ],
    });

    paymentRepo.seedOrder({
      id: cancelledOrderId,
      restaurantId: tenantA.restaurantId,
      branchId: tenantA.branchId,
      branchName: "Main Branch",
      tableId: "table-1",
      tableNumber: "T1",
      tableDisplayName: "Table 1",
      orderNumber: "DF-20261223-CANC01",
      orderStatus: "cancelled",
      paymentMethod: "cash_at_counter",
      paymentStatus: "pending",
      subtotal: 500,
      taxAmount: 0,
      serviceCharge: 0,
      totalAmount: 500,
      customerNote: null,
      placedAt: now,
      items: [],
    });
  });

  it("collects cash payment, calculates change, prevents duplicate/already-paid, and generates snapshot receipt", async () => {
    const deps = { authRepo: p3.base.authRepo, paymentRepo };

    // Insufficient cash rejected
    await expect(
      collectCashPayment(
        staffA.request(),
        {
          restaurantId: tenantA.restaurantId,
          orderId: orderAId,
          idempotencyKey: "df_pay_idempotency_001",
          paymentMethod: "cash_at_table",
          amountReceived: 1000,
        },
        deps,
      ),
    ).rejects.toThrow(ValidationError);

    // Valid collection with change
    const collected = await collectCashPayment(
      staffA.request(),
      {
        restaurantId: tenantA.restaurantId,
        orderId: orderAId,
        idempotencyKey: "df_pay_idempotency_001",
        paymentMethod: "cash_at_table",
        amountReceived: 1500,
      },
      deps,
    );
    expect(collected.deduplicated).toBe(false);
    expect(collected.payment.amount).toBe(1380);
    expect(collected.payment.changeAmount).toBe(120);
    expect(collected.payment.receiptNumber).toMatch(/^RCP-/);

    // Idempotent retry returns existing payment
    const retry = await collectCashPayment(
      staffA.request(),
      {
        restaurantId: tenantA.restaurantId,
        orderId: orderAId,
        idempotencyKey: "df_pay_idempotency_001",
        paymentMethod: "cash_at_table",
        amountReceived: 1500,
      },
      deps,
    );
    expect(retry.deduplicated).toBe(true);
    expect(retry.payment.id).toBe(collected.payment.id);

    // Second different idempotency key on already-paid order fails with ConflictError
    await expect(
      collectCashPayment(
        staffA.request(),
        {
          restaurantId: tenantA.restaurantId,
          orderId: orderAId,
          idempotencyKey: "df_pay_idempotency_002",
          paymentMethod: "cash_at_table",
          amountReceived: 1500,
        },
        deps,
      ),
    ).rejects.toThrow(ConflictError);

    // Receipt preserves snapshot items
    const receipt = await getDigitalReceipt(
      staffA.request(),
      { restaurantId: tenantA.restaurantId, paymentId: collected.payment.id },
      deps,
    );
    expect(receipt.items[0]?.itemName).toBe("Cheez Burger");
    expect(receipt.items[0]?.unitPrice).toBe(600);
    expect(receipt.transactions).toHaveLength(1);
  });

  it("blocks cancelled orders, unauthorized roles, and cross-restaurant access", async () => {
    const deps = { authRepo: p3.base.authRepo, paymentRepo };

    // Cancelled order cannot be paid
    await expect(
      collectCashPayment(
        staffA.request(),
        {
          restaurantId: tenantA.restaurantId,
          orderId: cancelledOrderId,
          idempotencyKey: "df_pay_idempotency_003",
          paymentMethod: "cash_at_counter",
          amountReceived: 500,
        },
        deps,
      ),
    ).rejects.toThrow(ValidationError);

    // Kitchen role cannot collect payments
    await expect(
      collectCashPayment(
        kitchenA.request(),
        {
          restaurantId: tenantA.restaurantId,
          orderId: orderAId,
          idempotencyKey: "df_pay_idempotency_004",
          paymentMethod: "cash_at_table",
          amountReceived: 1380,
        },
        deps,
      ),
    ).rejects.toThrow(AuthorizationError);

    // Restaurant B cannot list or collect Restaurant A payments
    await expect(
      listPaymentHistory(ownerB.request(), { restaurantId: tenantA.restaurantId }, deps),
    ).rejects.toThrow(AuthorizationError);
  });

  it("restricts manual cash refunds to owner/manager and preserves immutable ledger", async () => {
    const deps = { authRepo: p3.base.authRepo, paymentRepo };

    const collected = await collectCashPayment(
      staffA.request(),
      {
        restaurantId: tenantA.restaurantId,
        orderId: orderAId,
        idempotencyKey: "df_pay_idempotency_005",
        paymentMethod: "cash_at_counter",
        amountReceived: 1380,
      },
      deps,
    );

    // Staff cannot issue refunds
    await expect(
      refundCashPayment(
        staffA.request(),
        {
          restaurantId: tenantA.restaurantId,
          paymentId: collected.payment.id,
          refundAmount: 500,
          reason: "Unauthorized attempt",
        },
        deps,
      ),
    ).rejects.toThrow(AuthorizationError);

    // Owner issues partial manual cash refund
    const partial = await refundCashPayment(
      ownerA.request(),
      {
        restaurantId: tenantA.restaurantId,
        paymentId: collected.payment.id,
        refundAmount: 380,
        reason: "One drink was out of stock",
      },
      deps,
    );
    expect(partial.payment.paymentStatus).toBe("partially_refunded");
    expect(partial.payment.refundedAmount).toBe(380);
    expect(partial.transactions).toHaveLength(2);
    expect(partial.transactions[0]?.transactionType).toBe("cash_refund");
  });
});
