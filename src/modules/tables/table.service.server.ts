import { z } from "zod";
import {
  canAccessBranch,
  canAccessRestaurant,
  requireBranchAccess,
  requireCurrentUser,
  supabaseAuthorizationRepository,
  type AuthorizationRepository,
} from "@/lib/authorization/authorization.server";
import { AuthorizationError, ConflictError, NotFoundError } from "@/lib/errors/app-error";
import { enforceRateLimit } from "@/lib/security/rate-limit.server";
import { parseWithSchema } from "@/lib/validation/parse";
import { supabaseTableRepository, type TableRepository } from "./table.repository.server";
import {
  createTableSchema,
  listTablesSchema,
  toggleTableStatusSchema,
  updateTableSchema,
} from "./table.schema";
import type { RestaurantTableOverview, TableRecord, TableWithStatus } from "./table.types";

export interface TableServiceDeps {
  authRepo?: AuthorizationRepository | undefined;
  tableRepo?: TableRepository | undefined;
}

const uuidSchema = z.string().uuid("Invalid ID.");

export async function getBranchTables(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: TableServiceDeps = {},
): Promise<TableWithStatus[]> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const tableRepo = deps.tableRepo ?? supabaseTableRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(listTablesSchema, rawInput);

  const allowed = await canAccessBranch(
    user.id,
    input.branchId,
    { allowSuspendedRead: true },
    authRepo,
  );
  if (!allowed) {
    throw new AuthorizationError("You do not have access to this branch's tables.");
  }

  return tableRepo.listByBranchWithStatus(input.branchId);
}

export async function getRestaurantTableOverview(
  request: Request | null | undefined,
  rawRestaurantId: unknown,
  deps: TableServiceDeps = {},
): Promise<RestaurantTableOverview> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const tableRepo = deps.tableRepo ?? supabaseTableRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const restaurantId = parseWithSchema(uuidSchema, rawRestaurantId);

  const allowed = await canAccessRestaurant(
    user.id,
    restaurantId,
    { allowSuspendedRead: true },
    authRepo,
  );
  if (!allowed) {
    throw new AuthorizationError("You do not have access to this restaurant's table overview.");
  }

  return tableRepo.getRestaurantOverview(restaurantId);
}

export async function createTable(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: TableServiceDeps = {},
): Promise<TableRecord> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const tableRepo = deps.tableRepo ?? supabaseTableRepository;

  const { user, accessToken } = await requireCurrentUser(request, authRepo);
  enforceRateLimit({
    bucket: "tables:create",
    key: user.id,
    limit: 40,
    windowMs: 60_000,
  });

  const input = parseWithSchema(createTableSchema, rawInput);
  const branch = await requireBranchAccess(user.id, input.branchId, ["owner", "manager"], authRepo);
  const isAdmin = await authRepo.isPlatformAdmin(user.id);

  const existing = await tableRepo.findByBranchAndNumber(input.branchId, input.tableNumber);
  if (existing) {
    throw new ConflictError(`Table number "${input.tableNumber}" already exists in this branch.`);
  }

  return tableRepo.create(
    {
      restaurantId: branch.restaurantId,
      branchId: branch.id,
      tableNumber: input.tableNumber,
      displayName: input.displayName,
      capacity: input.capacity,
    },
    { userId: user.id, accessToken, isPlatformAdmin: isAdmin },
  );
}

export async function updateTable(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: TableServiceDeps = {},
): Promise<TableRecord> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const tableRepo = deps.tableRepo ?? supabaseTableRepository;

  const { user, accessToken } = await requireCurrentUser(request, authRepo);
  enforceRateLimit({
    bucket: "tables:update",
    key: user.id,
    limit: 50,
    windowMs: 60_000,
  });

  const input = parseWithSchema(updateTableSchema, rawInput);
  const current = await tableRepo.findById(input.tableId);
  if (!current) {
    throw new NotFoundError("Table not found.");
  }

  await requireBranchAccess(user.id, current.branchId, ["owner", "manager"], authRepo);
  const isAdmin = await authRepo.isPlatformAdmin(user.id);

  const duplicate = await tableRepo.findByBranchAndNumber(current.branchId, input.tableNumber);
  if (duplicate && duplicate.id !== current.id) {
    throw new ConflictError(`Table number "${input.tableNumber}" already exists in this branch.`);
  }

  return tableRepo.update(input, { userId: user.id, accessToken, isPlatformAdmin: isAdmin });
}

export async function setTableStatus(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: TableServiceDeps = {},
): Promise<TableRecord> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const tableRepo = deps.tableRepo ?? supabaseTableRepository;

  const { user, accessToken } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(toggleTableStatusSchema, rawInput);

  const current = await tableRepo.findById(input.tableId);
  if (!current) {
    throw new NotFoundError("Table not found.");
  }

  await requireBranchAccess(user.id, current.branchId, ["owner", "manager"], authRepo);
  const isAdmin = await authRepo.isPlatformAdmin(user.id);

  return tableRepo.updateStatus(input.tableId, input.status, {
    userId: user.id,
    accessToken,
    isPlatformAdmin: isAdmin,
  });
}
