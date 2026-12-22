import {
  canAccessBranch,
  requireBranchAccess,
  requireCurrentUser,
  supabaseAuthorizationRepository,
  type AuthorizationRepository,
} from "@/lib/authorization/authorization.server";
import { AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors/app-error";
import { parseWithSchema } from "@/lib/validation/parse";
import {
  supabaseMenuAvailabilityRepository,
  type MenuAvailabilityRepository,
} from "./availability.repository.server";
import { listBranchAvailabilitySchema, setBranchAvailabilitySchema } from "./availability.schema";
import type {
  BranchMenuItemAvailabilityView,
  UpsertBranchAvailabilityResult,
} from "./availability.types";

export interface MenuAvailabilityServiceDeps {
  authRepo?: AuthorizationRepository | undefined;
  availabilityRepo?: MenuAvailabilityRepository | undefined;
}

export async function listBranchMenuAvailability(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: MenuAvailabilityServiceDeps = {},
): Promise<BranchMenuItemAvailabilityView[]> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const availabilityRepo = deps.availabilityRepo ?? supabaseMenuAvailabilityRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(listBranchAvailabilitySchema, rawInput);

  const branch = await authRepo.getBranchOwnership(input.branchId);
  if (!branch) throw new NotFoundError("Branch not found.");

  const allowed = await canAccessBranch(
    user.id,
    input.branchId,
    { allowSuspendedRead: true },
    authRepo,
  );
  if (!allowed) {
    throw new AuthorizationError("You do not have access to this branch's menu availability.");
  }

  return availabilityRepo.listForBranch(branch.restaurantId, branch.id);
}

export async function setBranchMenuItemAvailability(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: MenuAvailabilityServiceDeps = {},
): Promise<UpsertBranchAvailabilityResult> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const availabilityRepo = deps.availabilityRepo ?? supabaseMenuAvailabilityRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(setBranchAvailabilitySchema, rawInput);

  const branch = await requireBranchAccess(user.id, input.branchId, ["owner", "manager"], authRepo);
  const item = await availabilityRepo.findMenuItemState(input.menuItemId);
  if (!item) throw new NotFoundError("Menu item not found.");

  if (item.restaurantId !== branch.restaurantId) {
    throw new AuthorizationError("Menu item does not belong to this branch's restaurant.");
  }

  if (item.archivedAt) {
    throw new ValidationError("Archived menu items cannot be modified for branch availability.");
  }

  // Deactivated restaurant-level items must remain unavailable across all branches
  if (!item.isActive && input.isAvailable) {
    throw new ValidationError(
      "Cannot enable an item at the branch level while it is deactivated at the restaurant menu level.",
    );
  }

  return availabilityRepo.upsertAvailability({
    restaurantId: branch.restaurantId,
    branchId: branch.id,
    menuItemId: item.id,
    isAvailable: input.isAvailable,
    unavailableReason: input.unavailableReason?.trim() ? input.unavailableReason.trim() : null,
    updatedBy: user.id,
  });
}
