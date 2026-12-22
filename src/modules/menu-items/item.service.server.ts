import {
  requireCurrentUser,
  requireRestaurantRole,
  supabaseAuthorizationRepository,
  type AuthorizationRepository,
} from "@/lib/authorization/authorization.server";
import { NotFoundError, ValidationError } from "@/lib/errors/app-error";
import { enforceRateLimit } from "@/lib/security/rate-limit.server";
import { parseWithSchema } from "@/lib/validation/parse";
import { supabaseMenuItemRepository, type MenuItemRepository } from "./item.repository.server";
import {
  archiveMenuItemSchema,
  createMenuItemSchema,
  listMenuItemsSchema,
  menuDashboardStatsSchema,
  updateMenuItemSchema,
} from "./item.schema";
import type { MenuDashboardStats, MenuItemRecord } from "./item.types";

export interface MenuItemServiceDeps {
  authRepo?: AuthorizationRepository | undefined;
  itemRepo?: MenuItemRepository | undefined;
}

export async function listMenuItems(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: MenuItemServiceDeps = {},
): Promise<MenuItemRecord[]> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const itemRepo = deps.itemRepo ?? supabaseMenuItemRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(listMenuItemsSchema, rawInput);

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

  return itemRepo.listByRestaurant({
    restaurantId: input.restaurantId,
    categoryId: input.categoryId,
    search: input.search,
    statusFilter: input.statusFilter,
  });
}

export async function getMenuDashboardStats(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: MenuItemServiceDeps = {},
): Promise<MenuDashboardStats> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const itemRepo = deps.itemRepo ?? supabaseMenuItemRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(menuDashboardStatsSchema, rawInput);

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

  return itemRepo.getDashboardStats(input.restaurantId, input.branchId);
}

export async function createMenuItem(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: MenuItemServiceDeps = {},
): Promise<MenuItemRecord> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const itemRepo = deps.itemRepo ?? supabaseMenuItemRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  enforceRateLimit({ bucket: "menu:item-write", key: user.id, limit: 60, windowMs: 60_000 });

  const input = parseWithSchema(createMenuItemSchema, rawInput);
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

  const validCategory = await itemRepo.verifyCategoryInRestaurant(
    input.categoryId,
    input.restaurantId,
  );
  if (!validCategory) {
    throw new ValidationError("Selected category does not belong to this restaurant.");
  }

  const validGroups = await itemRepo.verifyModifierGroupsInRestaurant(
    input.modifierGroupIds,
    input.restaurantId,
  );
  if (!validGroups) {
    throw new ValidationError("One or more modifier groups do not belong to this restaurant.");
  }

  // Variant-based items must start inactive until at least one active variant is configured
  const effectiveIsActive = input.pricingMode === "variant" ? false : input.isActive;

  return itemRepo.create({
    restaurantId: input.restaurantId,
    categoryId: input.categoryId,
    name: input.name,
    shortDescription: input.shortDescription?.trim() ? input.shortDescription.trim() : null,
    description: input.description?.trim() ? input.description.trim() : null,
    imageUrl: input.imageUrl?.trim() ? input.imageUrl.trim() : null,
    pricingMode: input.pricingMode,
    basePrice: input.pricingMode === "variant" ? 0 : input.basePrice,
    preparationTimeMinutes: input.preparationTimeMinutes,
    dietaryLabels: Array.from(new Set(input.dietaryLabels)),
    isActive: effectiveIsActive,
    sortOrder: input.sortOrder,
    modifierGroupIds: input.modifierGroupIds,
  });
}

export async function updateMenuItem(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: MenuItemServiceDeps = {},
): Promise<MenuItemRecord> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const itemRepo = deps.itemRepo ?? supabaseMenuItemRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(updateMenuItemSchema, rawInput);

  const current = await itemRepo.findById(input.itemId);
  if (!current) {
    throw new NotFoundError("Menu item not found.");
  }
  if (current.archivedAt) {
    throw new ValidationError("Archived menu items cannot be edited. Restore the item first.");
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

  const validCategory = await itemRepo.verifyCategoryInRestaurant(
    input.categoryId,
    current.restaurantId,
  );
  if (!validCategory) {
    throw new ValidationError("Selected category does not belong to this restaurant.");
  }

  const validGroups = await itemRepo.verifyModifierGroupsInRestaurant(
    input.modifierGroupIds,
    current.restaurantId,
  );
  if (!validGroups) {
    throw new ValidationError("One or more modifier groups do not belong to this restaurant.");
  }

  if (input.pricingMode === "variant" && input.isActive) {
    const activeVariantCount = await itemRepo.countActiveVariants(current.id);
    if (activeVariantCount < 1) {
      throw new ValidationError(
        "Variant-based items must have at least one active variant before being published.",
      );
    }
  }

  return itemRepo.update({
    itemId: current.id,
    restaurantId: current.restaurantId,
    categoryId: input.categoryId,
    name: input.name,
    shortDescription: input.shortDescription?.trim() ? input.shortDescription.trim() : null,
    description: input.description?.trim() ? input.description.trim() : null,
    imageUrl: input.imageUrl?.trim() ? input.imageUrl.trim() : null,
    pricingMode: input.pricingMode,
    basePrice: input.pricingMode === "variant" ? 0 : input.basePrice,
    preparationTimeMinutes: input.preparationTimeMinutes,
    dietaryLabels: Array.from(new Set(input.dietaryLabels)),
    isActive: input.isActive,
    sortOrder: input.sortOrder,
    modifierGroupIds: input.modifierGroupIds,
  });
}

export async function archiveMenuItem(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: MenuItemServiceDeps = {},
): Promise<MenuItemRecord> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const itemRepo = deps.itemRepo ?? supabaseMenuItemRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(archiveMenuItemSchema, rawInput);

  const current = await itemRepo.findById(input.itemId);
  if (!current) {
    throw new NotFoundError("Menu item not found.");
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

  return itemRepo.setArchived(current.id, input.archive);
}
