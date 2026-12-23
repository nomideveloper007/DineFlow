import {
  requireBranchAccess,
  requireCurrentUser,
  requireRestaurantRole,
  supabaseAuthorizationRepository,
  type AuthorizationRepository,
} from "@/lib/authorization/authorization.server";
import { AuthorizationError, NotFoundError, ValidationError } from "@/lib/errors/app-error";
import { parseWithSchema } from "@/lib/validation/parse";
import { canTransitionOrderStatus } from "@/modules/orders/order.schema";
import type { OrderStatus, RestaurantRole } from "@/types/domain";
import { supabaseKitchenRepository, type KitchenRepository } from "./kitchen.repository.server";
import {
  getKitchenOrderDetailSchema,
  listKitchenOrdersSchema,
  transitionOrderStatusSchema,
} from "./kitchen.schema";
import type { KitchenOrderDetailResult, KitchenOrdersListResult } from "./kitchen.types";

export interface KitchenServiceDeps {
  authRepo?: AuthorizationRepository | undefined;
  kitchenRepo?: KitchenRepository | undefined;
}

const KITCHEN_READ_ROLES: readonly RestaurantRole[] = ["owner", "manager", "staff", "kitchen"];

/**
 * Role-based transition permissions:
 * - owner, manager, kitchen: full lifecycle (confirmed, preparing, ready, served, cancelled)
 * - staff: can confirm new orders and mark ready orders as served
 */
export function canRolePerformTransition(
  role: RestaurantRole,
  fromStatus: OrderStatus,
  toStatus: OrderStatus,
): boolean {
  if (!canTransitionOrderStatus(fromStatus, toStatus)) {
    return false;
  }
  if (role === "owner" || role === "manager" || role === "kitchen") {
    return true;
  }
  if (role === "staff") {
    return (
      (fromStatus === "placed" && toStatus === "confirmed") ||
      (fromStatus === "ready" && toStatus === "served")
    );
  }
  return false;
}

export async function listKitchenOrders(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: KitchenServiceDeps = {},
): Promise<KitchenOrdersListResult> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const kitchenRepo = deps.kitchenRepo ?? supabaseKitchenRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(listKitchenOrdersSchema, rawInput);

  await requireRestaurantRole(
    {
      userId: user.id,
      restaurantId: input.restaurantId,
      allowedRoles: KITCHEN_READ_ROLES,
      allowSuspendedRead: true,
    },
    authRepo,
  );

  if (input.branchId) {
    const branch = await requireBranchAccess(
      user.id,
      input.branchId,
      KITCHEN_READ_ROLES,
      authRepo,
    );
    if (branch.restaurantId !== input.restaurantId) {
      throw new AuthorizationError("Branch does not belong to the requested restaurant.");
    }
  }

  return kitchenRepo.listOrders({
    restaurantId: input.restaurantId,
    branchId: input.branchId,
    statusFilter: input.statusFilter,
    search: input.search ?? null,
    limit: input.limit,
    offset: input.offset,
  });
}

export async function getKitchenOrderDetail(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: KitchenServiceDeps = {},
): Promise<KitchenOrderDetailResult> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const kitchenRepo = deps.kitchenRepo ?? supabaseKitchenRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(getKitchenOrderDetailSchema, rawInput);

  await requireRestaurantRole(
    {
      userId: user.id,
      restaurantId: input.restaurantId,
      allowedRoles: KITCHEN_READ_ROLES,
      allowSuspendedRead: true,
    },
    authRepo,
  );

  const order = await kitchenRepo.findOrderById(input.restaurantId, input.orderId);
  if (!order) {
    throw new NotFoundError("Order was not found in this restaurant.");
  }

  const history = await kitchenRepo.listOrderStatusHistory(input.restaurantId, input.orderId);
  return { order, history };
}

export async function transitionKitchenOrderStatus(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: KitchenServiceDeps = {},
): Promise<KitchenOrderDetailResult> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const kitchenRepo = deps.kitchenRepo ?? supabaseKitchenRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(transitionOrderStatusSchema, rawInput);

  const membership = await requireRestaurantRole(
    {
      userId: user.id,
      restaurantId: input.restaurantId,
      allowedRoles: KITCHEN_READ_ROLES,
    },
    authRepo,
  );

  const existing = await kitchenRepo.findOrderById(input.restaurantId, input.orderId);
  if (!existing) {
    throw new NotFoundError("Order was not found in this restaurant.");
  }

  if (!canTransitionOrderStatus(existing.status, input.newStatus)) {
    throw new ValidationError(
      `Cannot move order from "${existing.status}" to "${input.newStatus}".`,
    );
  }

  if (!canRolePerformTransition(membership.role, existing.status, input.newStatus)) {
    throw new AuthorizationError(
      `Your role (${membership.role}) is not permitted to transition orders from "${existing.status}" to "${input.newStatus}".`,
    );
  }

  await kitchenRepo.transitionOrderStatusAtomic({
    restaurantId: input.restaurantId,
    orderId: input.orderId,
    actorId: user.id,
    newStatus: input.newStatus,
    expectedCurrentStatus: input.expectedCurrentStatus ?? existing.status,
    reason: input.reason ?? null,
  });

  const [updatedOrder, history] = await Promise.all([
    kitchenRepo.findOrderById(input.restaurantId, input.orderId),
    kitchenRepo.listOrderStatusHistory(input.restaurantId, input.orderId),
  ]);

  if (!updatedOrder) {
    throw new NotFoundError("Updated order could not be reloaded.");
  }

  return { order: updatedOrder, history };
}
