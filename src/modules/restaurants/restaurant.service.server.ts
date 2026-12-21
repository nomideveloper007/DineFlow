import { z } from "zod";
import {
  canAccessRestaurant,
  requireCurrentUser,
  requirePlatformAdmin,
  supabaseAuthorizationRepository,
  type AuthorizationRepository,
} from "@/lib/authorization/authorization.server";
import {
  sendInvitationEmail,
  type sendInvitationEmail as SendEmailFn,
} from "@/lib/email/resend.server";
import { AuthorizationError, ConflictError, NotFoundError } from "@/lib/errors/app-error";
import { enforceRateLimit } from "@/lib/security/rate-limit.server";
import { generateInvitationToken } from "@/lib/security/tokens.server";
import { parseWithSchema } from "@/lib/validation/parse";
import {
  supabaseRestaurantRepository,
  type RestaurantRepository,
} from "./restaurant.repository.server";
import {
  createRestaurantSchema,
  restaurantFilterSchema,
  updateRestaurantStatusSchema,
} from "./restaurant.schema";
import type {
  CreateRestaurantResult,
  RestaurantDetail,
  RestaurantListItem,
} from "./restaurant.types";

export interface RestaurantServiceDeps {
  authRepo?: AuthorizationRepository | undefined;
  restaurantRepo?: RestaurantRepository | undefined;
  sendEmail?: typeof SendEmailFn | undefined;
}

const uuidSchema = z.string().uuid("Invalid restaurant ID.");

export async function createRestaurant(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: RestaurantServiceDeps = {},
): Promise<CreateRestaurantResult> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const restaurantRepo = deps.restaurantRepo ?? supabaseRestaurantRepository;
  const sendEmail = deps.sendEmail ?? sendInvitationEmail;

  const admin = await requirePlatformAdmin(request, authRepo);

  enforceRateLimit({
    bucket: "admin:create-restaurant",
    key: admin.id,
    limit: 20,
    windowMs: 60_000,
  });

  const input = parseWithSchema(createRestaurantSchema, rawInput);

  const existing = await restaurantRepo.findBySlug(input.slug);
  if (existing) {
    throw new ConflictError(`A restaurant with slug "${input.slug}" already exists.`);
  }

  const { rawToken, tokenHash, expiresAt } = generateInvitationToken();

  const created = await restaurantRepo.createTransactional({
    ...input,
    actorId: admin.id,
    tokenHash,
    expiresAt,
  });

  // Email delivery executes after transaction commit so transient mail issues never corrupt tenant creation
  const emailDelivery = await sendEmail({
    toEmail: input.ownerEmail,
    restaurantName: input.name,
    role: "owner",
    rawToken,
    expiresAt,
    requestUrl: request?.url,
  });

  return {
    restaurantId: created.restaurantId,
    branchId: created.branchId,
    invitationId: created.invitationId,
    emailDelivery,
  };
}

export async function getRestaurants(
  request: Request | null | undefined,
  rawFilter: unknown = {},
  deps: RestaurantServiceDeps = {},
): Promise<RestaurantListItem[]> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const restaurantRepo = deps.restaurantRepo ?? supabaseRestaurantRepository;

  await requirePlatformAdmin(request, authRepo);
  const filter = parseWithSchema(restaurantFilterSchema, rawFilter ?? {});
  return restaurantRepo.listRestaurants(filter);
}

export async function getRestaurantById(
  request: Request | null | undefined,
  rawRestaurantId: unknown,
  deps: RestaurantServiceDeps = {},
): Promise<RestaurantDetail> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const restaurantRepo = deps.restaurantRepo ?? supabaseRestaurantRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const restaurantId = parseWithSchema(uuidSchema, rawRestaurantId);

  const allowed = await canAccessRestaurant(
    user.id,
    restaurantId,
    { allowSuspendedRead: true },
    authRepo,
  );
  if (!allowed) {
    throw new AuthorizationError("You are not authorized to access this restaurant.");
  }

  const detail = await restaurantRepo.findDetailById(restaurantId);
  if (!detail) {
    throw new NotFoundError("Restaurant not found.");
  }

  return detail;
}

export async function updateRestaurantStatus(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: RestaurantServiceDeps = {},
): Promise<{ restaurantId: string; status: string }> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const restaurantRepo = deps.restaurantRepo ?? supabaseRestaurantRepository;

  const admin = await requirePlatformAdmin(request, authRepo);
  enforceRateLimit({
    bucket: "admin:update-restaurant-status",
    key: admin.id,
    limit: 30,
    windowMs: 60_000,
  });

  const input = parseWithSchema(updateRestaurantStatusSchema, rawInput);
  await restaurantRepo.updateStatus(admin.id, input.restaurantId, input.status);

  return {
    restaurantId: input.restaurantId,
    status: input.status,
  };
}
