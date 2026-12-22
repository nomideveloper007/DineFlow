import {
  requireCurrentUser,
  requireRestaurantRole,
  supabaseAuthorizationRepository,
  type AuthorizationRepository,
} from "@/lib/authorization/authorization.server";
import { NotFoundError, ValidationError } from "@/lib/errors/app-error";
import { enforceRateLimit } from "@/lib/security/rate-limit.server";
import { parseWithSchema } from "@/lib/validation/parse";
import {
  supabaseMenuCategoryRepository,
  type MenuCategoryRepository,
} from "./category.repository.server";
import {
  createMenuCategorySchema,
  listMenuCategoriesSchema,
  removeMenuCategorySchema,
  reorderMenuCategoriesSchema,
  updateMenuCategorySchema,
} from "./category.schema";
import type { MenuCategoryRecord, MenuCategoryWithCount } from "./category.types";

export interface MenuCategoryServiceDeps {
  authRepo?: AuthorizationRepository | undefined;
  categoryRepo?: MenuCategoryRepository | undefined;
}

export async function listMenuCategories(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: MenuCategoryServiceDeps = {},
): Promise<MenuCategoryWithCount[]> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const categoryRepo = deps.categoryRepo ?? supabaseMenuCategoryRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(listMenuCategoriesSchema, rawInput);

  const isAdmin = await authRepo.isPlatformAdmin(user.id);
  if (!isAdmin) {
    await requireRestaurantRole(
      {
        userId: user.id,
        restaurantId: input.restaurantId,
        allowedRoles: ["owner", "manager", "staff", "kitchen"],
        allowSuspendedRead: true,
      },
      authRepo,
    );
  }

  return categoryRepo.listByRestaurant({
    restaurantId: input.restaurantId,
    search: input.search,
    includeArchived: input.includeArchived,
  });
}

export async function createMenuCategory(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: MenuCategoryServiceDeps = {},
): Promise<MenuCategoryRecord> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const categoryRepo = deps.categoryRepo ?? supabaseMenuCategoryRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  enforceRateLimit({ bucket: "menu:category-write", key: user.id, limit: 40, windowMs: 60_000 });

  const input = parseWithSchema(createMenuCategorySchema, rawInput);
  const isAdmin = await authRepo.isPlatformAdmin(user.id);
  if (!isAdmin) {
    await requireRestaurantRole(
      {
        userId: user.id,
        restaurantId: input.restaurantId,
        allowedRoles: ["owner", "manager"],
        allowSuspendedRead: false,
      },
      authRepo,
    );
  }

  const existing = await categoryRepo.listByRestaurant({ restaurantId: input.restaurantId });
  const nextSort = input.sortOrder ?? existing.length;

  return categoryRepo.create({
    restaurantId: input.restaurantId,
    name: input.name,
    description: input.description?.trim() ? input.description.trim() : null,
    imageUrl: input.imageUrl?.trim() ? input.imageUrl.trim() : null,
    sortOrder: nextSort,
    isActive: input.isActive,
  });
}

export async function updateMenuCategory(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: MenuCategoryServiceDeps = {},
): Promise<MenuCategoryRecord> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const categoryRepo = deps.categoryRepo ?? supabaseMenuCategoryRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(updateMenuCategorySchema, rawInput);

  const current = await categoryRepo.findById(input.categoryId);
  if (!current || current.archivedAt) {
    throw new NotFoundError("Menu category not found.");
  }

  const isAdmin = await authRepo.isPlatformAdmin(user.id);
  if (!isAdmin) {
    await requireRestaurantRole(
      {
        userId: user.id,
        restaurantId: current.restaurantId,
        allowedRoles: ["owner", "manager"],
        allowSuspendedRead: false,
      },
      authRepo,
    );
  }

  return categoryRepo.update({
    categoryId: current.id,
    name: input.name,
    description: input.description?.trim() ? input.description.trim() : null,
    imageUrl: input.imageUrl?.trim() ? input.imageUrl.trim() : null,
    sortOrder: input.sortOrder,
    isActive: input.isActive,
  });
}

export async function reorderMenuCategories(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: MenuCategoryServiceDeps = {},
): Promise<{ reordered: number }> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const categoryRepo = deps.categoryRepo ?? supabaseMenuCategoryRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(reorderMenuCategoriesSchema, rawInput);

  const uniqueIds = new Set(input.orderedCategoryIds);
  if (uniqueIds.size !== input.orderedCategoryIds.length) {
    throw new ValidationError("Duplicate category IDs are not allowed when reordering.");
  }

  const isAdmin = await authRepo.isPlatformAdmin(user.id);
  if (!isAdmin) {
    await requireRestaurantRole(
      {
        userId: user.id,
        restaurantId: input.restaurantId,
        allowedRoles: ["owner", "manager"],
        allowSuspendedRead: false,
      },
      authRepo,
    );
  }

  await categoryRepo.reorder(input.restaurantId, input.orderedCategoryIds);
  return { reordered: input.orderedCategoryIds.length };
}

export async function removeMenuCategory(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: MenuCategoryServiceDeps = {},
): Promise<{ categoryId: string; mode: "archive" | "delete"; movedItemsCount: number }> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const categoryRepo = deps.categoryRepo ?? supabaseMenuCategoryRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(removeMenuCategorySchema, rawInput);

  const current = await categoryRepo.findById(input.categoryId);
  if (!current) {
    throw new NotFoundError("Menu category not found.");
  }

  const isAdmin = await authRepo.isPlatformAdmin(user.id);
  if (!isAdmin) {
    await requireRestaurantRole(
      {
        userId: user.id,
        restaurantId: current.restaurantId,
        allowedRoles: ["owner", "manager"],
        allowSuspendedRead: false,
      },
      authRepo,
    );
  }

  if (input.targetCategoryId) {
    const target = await categoryRepo.findById(input.targetCategoryId);
    if (!target || target.restaurantId !== current.restaurantId || target.archivedAt) {
      throw new ValidationError(
        "Target category must belong to the same restaurant and be active.",
      );
    }
  }

  return categoryRepo.removeAtomic({
    actorId: user.id,
    categoryId: current.id,
    targetCategoryId: input.targetCategoryId,
    mode: input.mode,
  });
}
