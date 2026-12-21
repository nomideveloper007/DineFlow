import { z } from "zod";
import {
  canAccessRestaurant,
  requireBranchAccess,
  requireCurrentUser,
  requireRestaurantRole,
  supabaseAuthorizationRepository,
  type AuthorizationRepository,
} from "@/lib/authorization/authorization.server";
import { AuthorizationError } from "@/lib/errors/app-error";
import { enforceRateLimit } from "@/lib/security/rate-limit.server";
import { parseWithSchema } from "@/lib/validation/parse";
import { supabaseBranchRepository, type BranchRepository } from "./branch.repository.server";
import { createBranchSchema, deactivateBranchSchema, updateBranchSchema } from "./branch.schema";
import type { BranchRecord } from "./branch.types";

export interface BranchServiceDeps {
  authRepo?: AuthorizationRepository | undefined;
  branchRepo?: BranchRepository | undefined;
}

const uuidSchema = z.string().uuid("Invalid restaurant ID.");

export async function getBranches(
  request: Request | null | undefined,
  rawRestaurantId: unknown,
  deps: BranchServiceDeps = {},
): Promise<BranchRecord[]> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const branchRepo = deps.branchRepo ?? supabaseBranchRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const restaurantId = parseWithSchema(uuidSchema, rawRestaurantId);

  const allowed = await canAccessRestaurant(
    user.id,
    restaurantId,
    { allowSuspendedRead: true },
    authRepo,
  );
  if (!allowed) {
    throw new AuthorizationError("You do not have access to this restaurant's branches.");
  }

  return branchRepo.listByRestaurant(restaurantId);
}

export async function createBranch(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: BranchServiceDeps = {},
): Promise<BranchRecord> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const branchRepo = deps.branchRepo ?? supabaseBranchRepository;

  const { user, accessToken } = await requireCurrentUser(request, authRepo);
  enforceRateLimit({
    bucket: "branches:create",
    key: user.id,
    limit: 30,
    windowMs: 60_000,
  });

  const input = parseWithSchema(createBranchSchema, rawInput);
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

  return branchRepo.create(input, {
    userId: user.id,
    accessToken,
    isPlatformAdmin: isAdmin,
  });
}

export async function updateBranch(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: BranchServiceDeps = {},
): Promise<BranchRecord> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const branchRepo = deps.branchRepo ?? supabaseBranchRepository;

  const { user, accessToken } = await requireCurrentUser(request, authRepo);
  enforceRateLimit({
    bucket: "branches:update",
    key: user.id,
    limit: 40,
    windowMs: 60_000,
  });

  const input = parseWithSchema(updateBranchSchema, rawInput);
  const isAdmin = await authRepo.isPlatformAdmin(user.id);
  await requireBranchAccess(user.id, input.branchId, ["owner", "manager"], authRepo);

  return branchRepo.update(input, {
    userId: user.id,
    accessToken,
    isPlatformAdmin: isAdmin,
  });
}

export async function deactivateBranch(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: BranchServiceDeps = {},
): Promise<BranchRecord> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const branchRepo = deps.branchRepo ?? supabaseBranchRepository;

  const { user, accessToken } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(deactivateBranchSchema, rawInput);
  const isAdmin = await authRepo.isPlatformAdmin(user.id);

  await requireBranchAccess(user.id, input.branchId, ["owner", "manager"], authRepo);

  return branchRepo.deactivate(input.branchId, {
    userId: user.id,
    accessToken,
    isPlatformAdmin: isAdmin,
  });
}
