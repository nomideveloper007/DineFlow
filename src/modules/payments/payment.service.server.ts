import { randomBytes } from "node:crypto";
import {
  requireBranchAccess,
  requireCurrentUser,
  requireRestaurantRole,
  supabaseAuthorizationRepository,
  type AuthorizationRepository,
} from "@/lib/authorization/authorization.server";
import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors/app-error";
import { parseWithSchema } from "@/lib/validation/parse";
import type { RestaurantRole } from "@/types/domain";
import { calculateCashChange, validateRefundBounds } from "./payment-math";
import { supabasePaymentRepository, type PaymentRepository } from "./payment.repository.server";
import {
  collectCashPaymentSchema,
  getReceiptSchema,
  listPaymentHistorySchema,
  listUnpaidOrdersSchema,
  refundCashPaymentSchema,
} from "./payment.schema";
import type {
  CollectCashPaymentResult,
  DigitalReceiptView,
  PaymentRecordView,
  UnpaidOrderView,
} from "./payment.types";

export interface PaymentServiceDeps {
  authRepo?: AuthorizationRepository | undefined;
  paymentRepo?: PaymentRepository | undefined;
  now?: (() => Date) | undefined;
}

const PAYMENT_COLLECT_ROLES: readonly RestaurantRole[] = ["owner", "manager", "staff"];
const PAYMENT_REFUND_ROLES: readonly RestaurantRole[] = ["owner", "manager"];

function generateReceiptNumber(now: Date): string {
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  const suffix = randomBytes(3).toString("hex").toUpperCase();
  return `RCP-${yyyy}${mm}${dd}-${suffix}`;
}

export async function listUnpaidOrders(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: PaymentServiceDeps = {},
): Promise<{ orders: UnpaidOrderView[]; hasMore: boolean }> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const paymentRepo = deps.paymentRepo ?? supabasePaymentRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(listUnpaidOrdersSchema, rawInput);

  await requireRestaurantRole(
    {
      userId: user.id,
      restaurantId: input.restaurantId,
      allowedRoles: PAYMENT_COLLECT_ROLES,
      allowSuspendedRead: true,
    },
    authRepo,
  );

  if (input.branchId) {
    const branch = await requireBranchAccess(
      user.id,
      input.branchId,
      PAYMENT_COLLECT_ROLES,
      authRepo,
    );
    if (branch.restaurantId !== input.restaurantId) {
      throw new AuthorizationError("Branch does not belong to the requested restaurant.");
    }
  }

  return paymentRepo.listUnpaidOrders({
    restaurantId: input.restaurantId,
    branchId: input.branchId,
    paymentMethod: input.paymentMethod,
    tableNumber: input.tableNumber,
    date: input.date,
    search: input.search,
    limit: input.limit,
    offset: input.offset,
  });
}

export async function collectCashPayment(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: PaymentServiceDeps = {},
): Promise<CollectCashPaymentResult> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const paymentRepo = deps.paymentRepo ?? supabasePaymentRepository;
  const now = deps.now ? deps.now() : new Date();

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(collectCashPaymentSchema, rawInput);

  await requireRestaurantRole(
    {
      userId: user.id,
      restaurantId: input.restaurantId,
      allowedRoles: PAYMENT_COLLECT_ROLES,
    },
    authRepo,
  );

  const order = await paymentRepo.findOrderForPayment(input.restaurantId, input.orderId);
  if (!order) {
    throw new NotFoundError("Order was not found in this restaurant.");
  }

  if (order.orderStatus === "cancelled") {
    throw new ValidationError("Cancelled orders cannot be paid.");
  }

  if (order.paymentStatus !== "pending") {
    // Allow idempotent replay if a payment was already recorded with the same idempotencyKey
    const { paymentId, deduplicated } = await paymentRepo.collectCashPaymentAtomic({
      restaurantId: input.restaurantId,
      orderId: input.orderId,
      actorId: user.id,
      idempotencyKey: input.idempotencyKey,
      receiptNumber: generateReceiptNumber(now),
      paymentMethod: input.paymentMethod,
      amountReceived: input.amountReceived,
    });
    const existing = await paymentRepo.findPaymentById(input.restaurantId, paymentId);
    if (!existing) throw new ConflictError("This order has already been paid.");
    return { payment: existing, deduplicated };
  }

  const cashCheck = calculateCashChange({
    payableTotal: order.totalAmount,
    amountReceived: input.amountReceived,
  });
  if (!cashCheck.sufficient) {
    throw new ValidationError(
      `Cash received must be at least ${order.totalAmount.toFixed(2)}.`,
    );
  }

  const receiptNumber = generateReceiptNumber(now);
  const result = await paymentRepo.collectCashPaymentAtomic({
    restaurantId: input.restaurantId,
    orderId: input.orderId,
    actorId: user.id,
    idempotencyKey: input.idempotencyKey,
    receiptNumber,
    paymentMethod: input.paymentMethod,
    amountReceived: input.amountReceived,
  });

  const payment = await paymentRepo.findPaymentById(input.restaurantId, result.paymentId);
  if (!payment) {
    throw new NotFoundError("Payment record could not be loaded.");
  }

  return { payment, deduplicated: result.deduplicated };
}

export async function listPaymentHistory(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: PaymentServiceDeps = {},
): Promise<{ payments: PaymentRecordView[]; hasMore: boolean }> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const paymentRepo = deps.paymentRepo ?? supabasePaymentRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(listPaymentHistorySchema, rawInput);

  await requireRestaurantRole(
    {
      userId: user.id,
      restaurantId: input.restaurantId,
      allowedRoles: PAYMENT_COLLECT_ROLES,
      allowSuspendedRead: true,
    },
    authRepo,
  );

  if (input.branchId) {
    const branch = await requireBranchAccess(
      user.id,
      input.branchId,
      PAYMENT_COLLECT_ROLES,
      authRepo,
    );
    if (branch.restaurantId !== input.restaurantId) {
      throw new AuthorizationError("Branch does not belong to the requested restaurant.");
    }
  }

  return paymentRepo.listPaymentHistory({
    restaurantId: input.restaurantId,
    branchId: input.branchId,
    paymentMethod: input.paymentMethod,
    paymentStatus: input.paymentStatus,
    dateFrom: input.dateFrom,
    dateTo: input.dateTo,
    search: input.search,
    limit: input.limit,
    offset: input.offset,
  });
}

export async function getDigitalReceipt(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: PaymentServiceDeps = {},
): Promise<DigitalReceiptView> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const paymentRepo = deps.paymentRepo ?? supabasePaymentRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(getReceiptSchema, rawInput);

  await requireRestaurantRole(
    {
      userId: user.id,
      restaurantId: input.restaurantId,
      allowedRoles: PAYMENT_COLLECT_ROLES,
      allowSuspendedRead: true,
    },
    authRepo,
  );

  const receipt = await paymentRepo.getDigitalReceipt(input.restaurantId, input.paymentId);
  if (!receipt) {
    throw new NotFoundError("Receipt was not found in this restaurant.");
  }

  return receipt;
}

export async function refundCashPayment(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: PaymentServiceDeps = {},
): Promise<DigitalReceiptView> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const paymentRepo = deps.paymentRepo ?? supabasePaymentRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(refundCashPaymentSchema, rawInput);

  await requireRestaurantRole(
    {
      userId: user.id,
      restaurantId: input.restaurantId,
      allowedRoles: PAYMENT_REFUND_ROLES,
    },
    authRepo,
  );

  const existing = await paymentRepo.findPaymentById(input.restaurantId, input.paymentId);
  if (!existing) {
    throw new NotFoundError("Payment record was not found in this restaurant.");
  }

  const bounds = validateRefundBounds({
    originalAmount: existing.amount,
    alreadyRefunded: existing.refundedAmount,
    requestedRefund: input.refundAmount,
  });

  if (!bounds.valid) {
    throw new ValidationError("Refund amount exceeds the remaining refundable balance.");
  }

  await paymentRepo.refundCashPaymentAtomic({
    restaurantId: input.restaurantId,
    paymentId: input.paymentId,
    actorId: user.id,
    refundAmount: input.refundAmount,
    reason: input.reason,
  });

  const receipt = await paymentRepo.getDigitalReceipt(input.restaurantId, input.paymentId);
  if (!receipt) {
    throw new NotFoundError("Updated receipt could not be loaded.");
  }

  return receipt;
}
