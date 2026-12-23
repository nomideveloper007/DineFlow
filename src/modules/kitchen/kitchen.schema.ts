import { z } from "zod";
import { orderStatusSchema } from "@/modules/orders/order.schema";

export const kitchenStatusFilterSchema = z.enum([
  "active",
  "all",
  "placed",
  "confirmed",
  "preparing",
  "ready",
  "served",
  "cancelled",
]);

export type KitchenStatusFilter = z.infer<typeof kitchenStatusFilterSchema>;

export const listKitchenOrdersSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  branchId: z
    .string()
    .uuid("Invalid branch ID.")
    .optional()
    .nullable()
    .transform((v) => v || null),
  statusFilter: kitchenStatusFilterSchema.default("active"),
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

export const getKitchenOrderDetailSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  orderId: z.string().uuid("Invalid order ID."),
});

export const transitionOrderStatusSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  orderId: z.string().uuid("Invalid order ID."),
  newStatus: orderStatusSchema,
  expectedCurrentStatus: orderStatusSchema.optional().nullable(),
  reason: z
    .string()
    .trim()
    .max(500, "Reason must be 500 characters or fewer.")
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export type ListKitchenOrdersInput = z.input<typeof listKitchenOrdersSchema>;
export type GetKitchenOrderDetailInput = z.input<typeof getKitchenOrderDetailSchema>;
export type TransitionOrderStatusInput = z.input<typeof transitionOrderStatusSchema>;
