import { z } from "zod";
import { nonNegativePriceSchema } from "@/lib/validation/price";
import { orderPaymentMethodSchema } from "@/modules/orders/order.schema";

export const listUnpaidOrdersSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  branchId: z
    .string()
    .uuid("Invalid branch ID.")
    .optional()
    .nullable()
    .transform((v) => v || null),
  paymentMethod: orderPaymentMethodSchema
    .optional()
    .nullable()
    .transform((v) => v || null),
  tableNumber: z
    .string()
    .trim()
    .max(32)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD.")
    .optional()
    .nullable()
    .transform((v) => v || null),
  search: z
    .string()
    .trim()
    .max(80)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  limit: z.number().int().min(1).max(100).default(50),
  offset: z.number().int().min(0).max(5000).default(0),
});

export const collectCashPaymentSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  orderId: z.string().uuid("Invalid order ID."),
  idempotencyKey: z
    .string()
    .trim()
    .min(16, "Idempotency key is required.")
    .max(128, "Idempotency key is too long.")
    .regex(/^[a-zA-Z0-9_-]+$/, "Idempotency key contains invalid characters."),
  paymentMethod: orderPaymentMethodSchema,
  amountReceived: nonNegativePriceSchema,
});

export const listPaymentHistorySchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  branchId: z
    .string()
    .uuid("Invalid branch ID.")
    .optional()
    .nullable()
    .transform((v) => v || null),
  paymentMethod: orderPaymentMethodSchema
    .optional()
    .nullable()
    .transform((v) => v || null),
  paymentStatus: z
    .enum(["paid", "partially_refunded", "refunded"])
    .optional()
    .nullable()
    .transform((v) => v || null),
  dateFrom: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Start date must be YYYY-MM-DD.")
    .optional()
    .nullable()
    .transform((v) => v || null),
  dateTo: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "End date must be YYYY-MM-DD.")
    .optional()
    .nullable()
    .transform((v) => v || null),
  search: z
    .string()
    .trim()
    .max(80)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  limit: z.number().int().min(1).max(100).default(50),
  offset: z.number().int().min(0).max(5000).default(0),
});

export const getReceiptSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  paymentId: z.string().uuid("Invalid payment ID."),
});

export const refundCashPaymentSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  paymentId: z.string().uuid("Invalid payment ID."),
  refundAmount: nonNegativePriceSchema.refine(
    (v) => v > 0,
    "Refund amount must be greater than zero.",
  ),
  reason: z
    .string()
    .trim()
    .min(3, "Please provide a clear reason for this cash refund.")
    .max(500, "Reason must be 500 characters or fewer."),
});

export type ListUnpaidOrdersInput = z.input<typeof listUnpaidOrdersSchema>;
export type CollectCashPaymentInput = z.input<typeof collectCashPaymentSchema>;
export type ListPaymentHistoryInput = z.input<typeof listPaymentHistorySchema>;
export type GetReceiptInput = z.input<typeof getReceiptSchema>;
export type RefundCashPaymentInput = z.input<typeof refundCashPaymentSchema>;
