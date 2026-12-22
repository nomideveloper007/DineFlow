import {
  requireCurrentUser,
  requireRestaurantRole,
  supabaseAuthorizationRepository,
  type AuthorizationRepository,
} from "@/lib/authorization/authorization.server";
import { NotFoundError, ValidationError } from "@/lib/errors/app-error";
import { parseWithSchema } from "@/lib/validation/parse";
import { supabaseModifierRepository, type ModifierRepository } from "./modifier.repository.server";
import {
  archiveModifierGroupSchema,
  createModifierGroupSchema,
  createModifierOptionSchema,
  deleteModifierOptionSchema,
  listModifierGroupsSchema,
  updateModifierGroupSchema,
  updateModifierOptionSchema,
} from "./modifier.schema";
import type { ModifierGroupRecord, ModifierOptionRecord } from "./modifier.types";

export interface ModifierServiceDeps {
  authRepo?: AuthorizationRepository | undefined;
  modifierRepo?: ModifierRepository | undefined;
}

export async function listModifierGroups(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: ModifierServiceDeps = {},
): Promise<ModifierGroupRecord[]> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const modifierRepo = deps.modifierRepo ?? supabaseModifierRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(listModifierGroupsSchema, rawInput);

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

  return modifierRepo.listGroupsByRestaurant(input.restaurantId);
}

export async function createModifierGroup(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: ModifierServiceDeps = {},
): Promise<ModifierGroupRecord> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const modifierRepo = deps.modifierRepo ?? supabaseModifierRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(createModifierGroupSchema, rawInput);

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

  return modifierRepo.createGroup(input);
}

export async function updateModifierGroup(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: ModifierServiceDeps = {},
): Promise<ModifierGroupRecord> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const modifierRepo = deps.modifierRepo ?? supabaseModifierRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(updateModifierGroupSchema, rawInput);

  const current = await modifierRepo.findGroupById(input.groupId);
  if (!current || current.archivedAt) throw new NotFoundError("Modifier group not found.");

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

  if (input.isRequired && input.isActive) {
    const activeOptions = current.options.filter((o) => o.isActive).length;
    if (activeOptions < input.minSelections) {
      throw new ValidationError(
        `Required modifier group needs at least ${input.minSelections} active option(s) before activation.`,
      );
    }
  }

  return modifierRepo.updateGroup(input);
}

export async function archiveModifierGroup(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: ModifierServiceDeps = {},
): Promise<{ groupId: string; archived: true }> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const modifierRepo = deps.modifierRepo ?? supabaseModifierRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(archiveModifierGroupSchema, rawInput);

  const current = await modifierRepo.findGroupById(input.groupId);
  if (!current) throw new NotFoundError("Modifier group not found.");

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

  await modifierRepo.archiveGroup(current.id);
  return { groupId: current.id, archived: true };
}

export async function createModifierOption(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: ModifierServiceDeps = {},
): Promise<ModifierOptionRecord> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const modifierRepo = deps.modifierRepo ?? supabaseModifierRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(createModifierOptionSchema, rawInput);

  const group = await modifierRepo.findGroupById(input.modifierGroupId);
  if (!group || group.archivedAt) throw new NotFoundError("Modifier group not found.");

  const isAdmin = await authRepo.isPlatformAdmin(user.id);
  if (!isAdmin) {
    await requireRestaurantRole(
      {
        userId: user.id,
        restaurantId: group.restaurantId,
        allowedRoles: ["owner", "manager"],
        allowSuspendedRead: false,
      },
      authRepo,
    );
  }

  return modifierRepo.createOption({
    restaurantId: group.restaurantId,
    modifierGroupId: group.id,
    name: input.name,
    additionalPrice: input.additionalPrice,
    isActive: input.isActive,
    sortOrder: input.sortOrder,
  });
}

export async function updateModifierOption(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: ModifierServiceDeps = {},
): Promise<ModifierOptionRecord> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const modifierRepo = deps.modifierRepo ?? supabaseModifierRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(updateModifierOptionSchema, rawInput);

  const current = await modifierRepo.findOptionById(input.optionId);
  if (!current) throw new NotFoundError("Modifier option not found.");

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

  return modifierRepo.updateOption(input);
}

export async function deleteModifierOption(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: ModifierServiceDeps = {},
): Promise<{ optionId: string; deleted: true }> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const modifierRepo = deps.modifierRepo ?? supabaseModifierRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(deleteModifierOptionSchema, rawInput);

  const current = await modifierRepo.findOptionById(input.optionId);
  if (!current) throw new NotFoundError("Modifier option not found.");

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

  await modifierRepo.deleteOption(current.id);
  return { optionId: current.id, deleted: true };
}
