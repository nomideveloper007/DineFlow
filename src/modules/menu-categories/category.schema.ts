import { z } from "zod";

export const listMenuCategoriesSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  search: z.string().trim().max(120).optional(),
  includeArchived: z.boolean().optional(),
});

export const createMenuCategorySchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  name: z
    .string()
    .trim()
    .min(1, "Category name is required.")
    .max(120, "Category name must be 120 characters or fewer."),
  description: z.string().trim().max(500).optional(),
  imageUrl: z.string().trim().url("Invalid image URL.").max(1000).optional().or(z.literal("")),
  sortOrder: z.coerce.number().int().min(0).max(10_000).optional(),
  isActive: z.boolean().default(true),
});

export const updateMenuCategorySchema = z.object({
  categoryId: z.string().uuid("Invalid category ID."),
  name: z
    .string()
    .trim()
    .min(1, "Category name is required.")
    .max(120, "Category name must be 120 characters or fewer."),
  description: z.string().trim().max(500).optional(),
  imageUrl: z.string().trim().url("Invalid image URL.").max(1000).optional().or(z.literal("")),
  sortOrder: z.coerce.number().int().min(0).max(10_000),
  isActive: z.boolean(),
});

export const reorderMenuCategoriesSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  orderedCategoryIds: z
    .array(z.string().uuid("Invalid category ID."))
    .min(1, "At least one category ID is required."),
});

export const removeMenuCategorySchema = z.object({
  categoryId: z.string().uuid("Invalid category ID."),
  targetCategoryId: z.string().uuid("Invalid target category ID.").optional(),
  mode: z.enum(["archive", "delete"]).default("archive"),
});

export type ListMenuCategoriesInput = z.infer<typeof listMenuCategoriesSchema>;
export type CreateMenuCategoryInput = z.infer<typeof createMenuCategorySchema>;
export type UpdateMenuCategoryInput = z.infer<typeof updateMenuCategorySchema>;
export type ReorderMenuCategoriesInput = z.infer<typeof reorderMenuCategoriesSchema>;
export type RemoveMenuCategoryInput = z.infer<typeof removeMenuCategorySchema>;
