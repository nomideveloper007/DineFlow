import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { toPublicError } from "@/lib/errors/app-error";
import {
  createMenuCategorySchema,
  listMenuCategoriesSchema,
  removeMenuCategorySchema,
  reorderMenuCategoriesSchema,
  updateMenuCategorySchema,
  type CreateMenuCategoryInput,
  type ListMenuCategoriesInput,
  type RemoveMenuCategoryInput,
  type ReorderMenuCategoriesInput,
  type UpdateMenuCategoryInput,
} from "./category.schema";

export const listMenuCategoriesFn = createServerFn({ method: "GET" })
  .validator((input: ListMenuCategoriesInput) => listMenuCategoriesSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { listMenuCategories } = await import("./category.service.server");
    try {
      return { ok: true as const, data: await listMenuCategories(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const createMenuCategoryFn = createServerFn({ method: "POST" })
  .validator((input: CreateMenuCategoryInput) => createMenuCategorySchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { createMenuCategory } = await import("./category.service.server");
    try {
      return { ok: true as const, data: await createMenuCategory(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const updateMenuCategoryFn = createServerFn({ method: "POST" })
  .validator((input: UpdateMenuCategoryInput) => updateMenuCategorySchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { updateMenuCategory } = await import("./category.service.server");
    try {
      return { ok: true as const, data: await updateMenuCategory(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const reorderMenuCategoriesFn = createServerFn({ method: "POST" })
  .validator((input: ReorderMenuCategoriesInput) => reorderMenuCategoriesSchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { reorderMenuCategories } = await import("./category.service.server");
    try {
      return { ok: true as const, data: await reorderMenuCategories(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });

export const removeMenuCategoryFn = createServerFn({ method: "POST" })
  .validator((input: RemoveMenuCategoryInput) => removeMenuCategorySchema.parse(input))
  .handler(async ({ data }) => {
    const request = getRequest();
    const { removeMenuCategory } = await import("./category.service.server");
    try {
      return { ok: true as const, data: await removeMenuCategory(request, data) };
    } catch (err) {
      return { ok: false as const, error: toPublicError(err) };
    }
  });
