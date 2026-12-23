import { z } from "zod";
import { nonNegativePriceSchema } from "@/lib/validation/price";
import type { OrderStatus } from "@/types/domain";

export const MAX_QUANTITY_PER_ORDER_ITEM = 50;
export const MAX_ORDER_ITEMS = 50;

export const orderPaymentMethodSchema = z.enum(["cash_at_table", "cash_at_counter"]);

export const orderStatusSchema = z.enum([
  "placed",
  "confirmed",
  "preparing",
  "ready",
  "served",
  "cancelled",
]);

export const orderItemInputSchema = z.object({
  cartItemId: z.string().trim().min(1).max(120).optional(),
  menuItemId: z.string().uuid("Invalid menu item identifier."),
  variantId: z.string().uuid("Invalid variant identifier.").nullable().optional().default(null),
  modifierOptionIds: z
    .array(z.string().uuid("Invalid modifier option identifier."))
    .max(100, "Too many modifier options selected.")
    .default([]),
  quantity: z
    .number()
    .int("Quantity must be a whole number.")
    .min(1, "Quantity must be at least 1.")
    .max(MAX_QUANTITY_PER_ORDER_ITEM, `Quantity cannot exceed ${MAX_QUANTITY_PER_ORDER_ITEM}.`),
  specialInstructions: z
    .string()
    .trim()
    .max(300, "Special instructions must be 300 characters or fewer.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  expectedUnitPrice: nonNegativePriceSchema.optional(),
});

export const validateCartRequestSchema = z.object({
  items: z
    .array(orderItemInputSchema)
    .min(1, "Your cart is empty.")
    .max(MAX_ORDER_ITEMS, `Cart cannot contain more than ${MAX_ORDER_ITEMS} line items.`),
});

export const createGuestOrderSchema = z.object({
  idempotencyKey: z
    .string()
    .trim()
    .min(16, "Idempotency key is required.")
    .max(128, "Idempotency key is too long.")
    .regex(/^[a-zA-Z0-9_-]+$/, "Idempotency key contains invalid characters."),
  paymentMethod: orderPaymentMethodSchema,
  customerNote: z
    .string()
    .trim()
    .max(500, "Order note must be 500 characters or fewer.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  confirmedCashPayment: z
    .boolean()
    .refine((v) => v === true, "Please confirm that you will pay cash to restaurant staff."),
  items: z
    .array(orderItemInputSchema)
    .min(1, "Your cart is empty.")
    .max(MAX_ORDER_ITEMS, `An order cannot contain more than ${MAX_ORDER_ITEMS} line items.`),
});

export const orderIdParamSchema = z.object({
  orderId: z.string().uuid("Invalid order identifier."),
});

export const VALID_ORDER_STATUS_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  placed: ["confirmed", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["served"],
  served: [],
  cancelled: [],
};

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  return VALID_ORDER_STATUS_TRANSITIONS[from].includes(to);
}
