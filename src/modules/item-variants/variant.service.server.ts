import {
  requireCurrentUser,
  requireRestaurantRole,
  supabaseAuthorizationRepository,
  type AuthorizationRepository,
} from "@/lib/authorization/authorization.server";
import { NotFoundError, ValidationError } from "@/lib/errors/app-error";
import { parseWithSchema } from "@/lib/validation/parse";
import {
  supabaseItemVariantRepository,
  type ItemVariantRepository,
} from "./variant.repository.server";
import {
  archiveItemVariantSchema,
  createItemVariantSchema,
  updateItemVariantSchema,
} from "./variant.schema";
import type { ItemVariantRecord } from "./variant.types";

export interface ItemVariantServiceDeps {
  authRepo?: AuthorizationRepository | undefined;
  variantRepo?: ItemVariantRepository | undefined;
}

export async function createItemVariant(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: ItemVariantServiceDeps = {},
): Promise<ItemVariantRecord> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const variantRepo = deps.variantRepo ?? supabaseItemVariantRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(createItemVariantSchema, rawInput);

  const item = await variantRepo.findMenuItemOwnership(input.menuItemId);
  if (!item) throw new NotFoundError("Menu item not found.");
  if (item.archivedAt) throw new ValidationError("Cannot add variants to an archived menu item.");

  const isAdmin = await authRepo.isPlatformAdmin(user.id);
  if (!isAdmin) {
    await requireRestaurantRole(
      {
        userId: user.id,
        restaurantId: item.restaurantId,
        allowedRoles: ["owner", "manager"],
        allowSuspendedRead: false,
      },
      authRepo,
    );
  }

  return variantRepo.create({
    restaurantId: item.restaurantId,
    menuItemId: item.id,
    name: input.name,
    price: input.price,
    sku: input.sku?.trim() ? input.sku.trim() : null,
    sortOrder: input.sortOrder,
    isActive: input.isActive,
  });
}

export async function updateItemVariant(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: ItemVariantServiceDeps = {},
): Promise<ItemVariantRecord> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const variantRepo = deps.variantRepo ?? supabaseItemVariantRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(updateItemVariantSchema, rawInput);

  const current = await variantRepo.findById(input.variantId);
  if (!current || current.archivedAt) throw new NotFoundError("Item variant not found.");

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

  return variantRepo.update({
    variantId: current.id,
    name: input.name,
    price: input.price,
    sku: input.sku?.trim() ? input.sku.trim() : null,
    sortOrder: input.sortOrder,
    isActive: input.isActive,
  });
}

export async function archiveItemVariant(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: ItemVariantServiceDeps = {},
): Promise<ItemVariantRecord> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const variantRepo = deps.variantRepo ?? supabaseItemVariantRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(archiveItemVariantSchema, rawInput);

  const current = await variantRepo.findById(input.variantId);
  if (!current) throw new NotFoundError("Item variant not found.");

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

  return variantRepo.archive(current.id);
}
