import { z } from "zod";
import { nonNegativePriceSchema } from "@/lib/validation/price";

export const createItemVariantSchema = z.object({
  menuItemId: z.string().uuid("Invalid menu item ID."),
  name: z
    .string()
    .trim()
    .min(1, "Variant name is required.")
    .max(100, "Variant name must be 100 characters or fewer."),
  price: nonNegativePriceSchema,
  sku: z.string().trim().max(64).optional(),
  sortOrder: z.coerce.number().int().min(0).max(10_000).default(0),
  isActive: z.boolean().default(true),
});

export const updateItemVariantSchema = z.object({
  variantId: z.string().uuid("Invalid variant ID."),
  name: z
    .string()
    .trim()
    .min(1, "Variant name is required.")
    .max(100, "Variant name must be 100 characters or fewer."),
  price: nonNegativePriceSchema,
  sku: z.string().trim().max(64).optional(),
  sortOrder: z.coerce.number().int().min(0).max(10_000),
  isActive: z.boolean(),
});

export const archiveItemVariantSchema = z.object({
  variantId: z.string().uuid("Invalid variant ID."),
});

export type CreateItemVariantInput = z.infer<typeof createItemVariantSchema>;
export type UpdateItemVariantInput = z.infer<typeof updateItemVariantSchema>;
export type ArchiveItemVariantInput = z.infer<typeof archiveItemVariantSchema>;
