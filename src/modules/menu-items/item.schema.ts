import { z } from "zod";
import { nonNegativePriceSchema } from "@/lib/validation/price";

export const dietaryLabelSchema = z.enum([
  "vegetarian",
  "vegan",
  "spicy",
  "gluten_free",
  "contains_nuts",
]);

export const pricingModeSchema = z.enum(["fixed", "variant"]);

export const listMenuItemsSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  categoryId: z.string().uuid("Invalid category ID.").optional(),
  search: z.string().trim().max(160).optional(),
  statusFilter: z.enum(["all", "active", "inactive", "archived"]).default("all"),
});

export const menuDashboardStatsSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  branchId: z.string().uuid("Invalid branch ID.").optional(),
});

export const createMenuItemSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  categoryId: z.string().uuid("Please select a category."),
  name: z
    .string()
    .trim()
    .min(1, "Item name is required.")
    .max(160, "Item name must be 160 characters or fewer."),
  shortDescription: z.string().trim().max(240).optional(),
  description: z.string().trim().max(2000).optional(),
  imageUrl: z.string().trim().url("Invalid image URL.").max(1000).optional().or(z.literal("")),
  pricingMode: pricingModeSchema.default("fixed"),
  basePrice: nonNegativePriceSchema.default(0),
  preparationTimeMinutes: z.coerce
    .number()
    .int("Preparation time must be a whole number of minutes.")
    .min(1, "Preparation time must be at least 1 minute.")
    .max(240, "Preparation time cannot exceed 240 minutes.")
    .default(15),
  dietaryLabels: z.array(dietaryLabelSchema).default([]),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(10_000).default(0),
  modifierGroupIds: z.array(z.string().uuid()).default([]),
});

export const updateMenuItemSchema = z.object({
  itemId: z.string().uuid("Invalid menu item ID."),
  categoryId: z.string().uuid("Please select a category."),
  name: z
    .string()
    .trim()
    .min(1, "Item name is required.")
    .max(160, "Item name must be 160 characters or fewer."),
  shortDescription: z.string().trim().max(240).optional(),
  description: z.string().trim().max(2000).optional(),
  imageUrl: z.string().trim().url("Invalid image URL.").max(1000).optional().or(z.literal("")),
  pricingMode: pricingModeSchema,
  basePrice: nonNegativePriceSchema,
  preparationTimeMinutes: z.coerce.number().int().min(1).max(240),
  dietaryLabels: z.array(dietaryLabelSchema),
  isActive: z.boolean(),
  sortOrder: z.coerce.number().int().min(0).max(10_000),
  modifierGroupIds: z.array(z.string().uuid()),
});

export const archiveMenuItemSchema = z.object({
  itemId: z.string().uuid("Invalid menu item ID."),
  archive: z.boolean().default(true),
});

export type ListMenuItemsInput = z.infer<typeof listMenuItemsSchema>;
export type MenuDashboardStatsInput = z.infer<typeof menuDashboardStatsSchema>;
export type CreateMenuItemInput = z.infer<typeof createMenuItemSchema>;
export type UpdateMenuItemInput = z.infer<typeof updateMenuItemSchema>;
export type ArchiveMenuItemInput = z.infer<typeof archiveMenuItemSchema>;
