import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { toPublicError } from "@/lib/errors/app-error";
import {
  collectCashPaymentSchema,
  getReceiptSchema,
  listPaymentHistorySchema,
  listUnpaidOrdersSchema,
  refundCashPaymentSchema,
  type CollectCashPaymentInput,
  type GetReceiptInput,
  type ListPaymentHistoryInput,
  type ListUnpaidOrdersInput,
  type RefundCashPaymentInput,
} from "./payment.schema";

export const listUnpaidOrdersFn = createServerFn({ method: "GET" })
  .validator((input: ListUnpaidOrdersInput) => listUnpaidOrdersSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { listUnpaidOrders } = await import("./payment.service.server");
    try {
      return { ok: true as const, data: await listUnpaidOrders(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const collectCashPaymentFn = createServerFn({ method: "POST" })
  .validator((input: CollectCashPaymentInput) => collectCashPaymentSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { collectCashPayment } = await import("./payment.service.server");
    try {
      return { ok: true as const, data: await collectCashPayment(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const listPaymentHistoryFn = createServerFn({ method: "GET" })
  .validator((input: ListPaymentHistoryInput) => listPaymentHistorySchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { listPaymentHistory } = await import("./payment.service.server");
    try {
      return { ok: true as const, data: await listPaymentHistory(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const getDigitalReceiptFn = createServerFn({ method: "GET" })
  .validator((input: GetReceiptInput) => getReceiptSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { getDigitalReceipt } = await import("./payment.service.server");
    try {
      return { ok: true as const, data: await getDigitalReceipt(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const refundCashPaymentFn = createServerFn({ method: "POST" })
  .validator((input: RefundCashPaymentInput) => refundCashPaymentSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { refundCashPayment } = await import("./payment.service.server");
    try {
      return { ok: true as const, data: await refundCashPayment(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });
