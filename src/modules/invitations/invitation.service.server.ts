import { z } from "zod";
import {
  canAccessRestaurant,
  requireCurrentUser,
  requirePlatformAdmin,
  requireRestaurantRole,
  supabaseAuthorizationRepository,
  type AuthorizationRepository,
} from "@/lib/authorization/authorization.server";
import {
  sendInvitationEmail,
  type sendInvitationEmail as SendEmailFn,
} from "@/lib/email/resend.server";
import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors/app-error";
import { enforceRateLimit, getClientIdentifier } from "@/lib/security/rate-limit.server";
import { generateInvitationToken, hashInvitationToken } from "@/lib/security/tokens.server";
import { parseWithSchema } from "@/lib/validation/parse";
import {
  supabaseInvitationRepository,
  type InvitationRepository,
} from "./invitation.repository.server";
import {
  acceptInvitationSchema,
  activateInvitedAccountSchema,
  createInvitationSchema,
  revokeInvitationSchema,
  validateInvitationSchema,
} from "./invitation.schema";
import type {
  AcceptInvitationResult,
  CreateInvitationResult,
  InvitationRecord,
  InvitationValidationResult,
} from "./invitation.types";

export interface InvitationServiceDeps {
  authRepo?: AuthorizationRepository | undefined;
  invitationRepo?: InvitationRepository | undefined;
  sendEmail?: typeof SendEmailFn | undefined;
  now?: (() => Date) | undefined;
}

const uuidSchema = z.string().uuid("Invalid restaurant ID.");

export async function createInvitation(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: InvitationServiceDeps = {},
): Promise<CreateInvitationResult> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const invitationRepo = deps.invitationRepo ?? supabaseInvitationRepository;
  const sendEmail = deps.sendEmail ?? sendInvitationEmail;
  const now = deps.now ? deps.now() : new Date();

  const input = parseWithSchema(createInvitationSchema, rawInput);

  let actorId: string;
  if (input.role === "owner") {
    // Only Platform Super Admin may issue owner invitations
    const admin = await requirePlatformAdmin(request, authRepo);
    actorId = admin.id;
  } else {
    // Active restaurant owners may invite managers for their own active restaurant
    const { user } = await requireCurrentUser(request, authRepo);
    await requireRestaurantRole(
      {
        userId: user.id,
        restaurantId: input.restaurantId,
        allowedRoles: ["owner"],
        allowSuspendedRead: false,
      },
      authRepo,
    );
    actorId = user.id;
  }

  enforceRateLimit({
    bucket: "invitations:create",
    key: actorId,
    limit: 20,
    windowMs: 60_000,
    nowMs: now.getTime(),
  });

  const { rawToken, tokenHash, expiresAt } = generateInvitationToken(72, now);

  const created =
    input.role === "owner"
      ? await invitationRepo.createOwnerInvitation({
          actorId,
          restaurantId: input.restaurantId,
          email: input.email,
          tokenHash,
          expiresAt,
        })
      : await invitationRepo.createManagerInvitation({
          actorId,
          restaurantId: input.restaurantId,
          email: input.email,
          tokenHash,
          expiresAt,
        });

  const emailDelivery = await sendEmail({
    toEmail: input.email,
    restaurantName: created.restaurantName,
    role: input.role,
    rawToken,
    expiresAt,
    requestUrl: request?.url,
  });

  return {
    invitationId: created.invitationId,
    emailDelivery,
  };
}

export async function validateInvitation(
  rawInput: unknown,
  request?: Request | null,
  deps: InvitationServiceDeps = {},
): Promise<InvitationValidationResult> {
  const invitationRepo = deps.invitationRepo ?? supabaseInvitationRepository;
  const now = deps.now ? deps.now() : new Date();

  enforceRateLimit({
    bucket: "invitations:validate",
    key: getClientIdentifier(request),
    limit: 30,
    windowMs: 60_000,
    nowMs: now.getTime(),
  });

  const parsed = validateInvitationSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { valid: false, reason: "not_found" };
  }

  let tokenHash: string;
  try {
    tokenHash = hashInvitationToken(parsed.data.token);
  } catch {
    return { valid: false, reason: "not_found" };
  }

  const invitation = await invitationRepo.findByTokenHash(tokenHash);
  if (!invitation) {
    return { valid: false, reason: "not_found" };
  }

  const summary = {
    email: invitation.email,
    role: invitation.role,
    restaurantName: invitation.restaurant.name,
  };

  if (invitation.status === "revoked") {
    return { valid: false, reason: "revoked", invitation: summary };
  }

  if (invitation.status === "accepted") {
    return { valid: false, reason: "already_accepted", invitation: summary };
  }

  if (
    invitation.status === "expired" ||
    new Date(invitation.expiresAt).getTime() <= now.getTime()
  ) {
    if (invitation.status === "pending") {
      await invitationRepo.markExpired(invitation.id);
    }
    return { valid: false, reason: "expired", invitation: summary };
  }

  if (invitation.restaurant.status !== "active") {
    return { valid: false, reason: "restaurant_inactive", invitation: summary };
  }

  return {
    valid: true,
    invitation: {
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      expiresAt: invitation.expiresAt,
      restaurant: {
        id: invitation.restaurant.id,
        name: invitation.restaurant.name,
        slug: invitation.restaurant.slug,
      },
    },
  };
}

export async function activateInvitedAccount(
  rawInput: unknown,
  request?: Request | null,
  deps: InvitationServiceDeps = {},
): Promise<{ email: string; userId: string }> {
  const invitationRepo = deps.invitationRepo ?? supabaseInvitationRepository;
  const now = deps.now ? deps.now() : new Date();

  enforceRateLimit({
    bucket: "invitations:activate-account",
    key: getClientIdentifier(request),
    limit: 10,
    windowMs: 60_000,
    nowMs: now.getTime(),
  });

  const input = parseWithSchema(activateInvitedAccountSchema, rawInput);
  const validation = await validateInvitation({ token: input.token }, request, deps);

  if (!validation.valid) {
    throw new ValidationError(
      `Cannot activate account: invitation is ${validation.reason.replace("_", " ")}.`,
    );
  }

  const created = await invitationRepo.createConfirmedUserForInvite({
    email: validation.invitation.email,
    password: input.password,
    fullName: input.fullName,
    phone: input.phone.length > 0 ? input.phone : null,
    restaurantId: validation.invitation.restaurant.id,
  });

  return {
    email: validation.invitation.email,
    userId: created.userId,
  };
}

export async function acceptInvitation(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: InvitationServiceDeps = {},
): Promise<AcceptInvitationResult> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const invitationRepo = deps.invitationRepo ?? supabaseInvitationRepository;
  const now = deps.now ? deps.now() : new Date();

  const { user, accessToken } = await requireCurrentUser(request, authRepo);

  enforceRateLimit({
    bucket: "invitations:accept",
    key: user.id,
    limit: 15,
    windowMs: 60_000,
    nowMs: now.getTime(),
  });

  const input = parseWithSchema(acceptInvitationSchema, rawInput);
  const tokenHash = hashInvitationToken(input.token);

  const invitation = await invitationRepo.findByTokenHash(tokenHash);
  if (!invitation) {
    throw new NotFoundError("Invitation is invalid or does not exist.");
  }

  if (invitation.status === "revoked") {
    throw new ValidationError("This invitation has been revoked and can no longer be used.");
  }

  if (invitation.status === "accepted") {
    throw new ConflictError("This invitation has already been used.");
  }

  if (
    invitation.status === "expired" ||
    new Date(invitation.expiresAt).getTime() <= now.getTime()
  ) {
    if (invitation.status === "pending") {
      await invitationRepo.markExpired(invitation.id);
    }
    throw new ValidationError("This invitation has expired.");
  }

  if (invitation.restaurant.status !== "active") {
    throw new AuthorizationError(
      `Cannot accept invitation while restaurant is ${invitation.restaurant.status}.`,
    );
  }

  if (user.email.toLowerCase() !== invitation.email.toLowerCase()) {
    throw new AuthorizationError(
      `This invitation was issued to ${invitation.email}. You are signed in as ${user.email}.`,
    );
  }

  return invitationRepo.acceptAtomic({
    tokenHash,
    userId: user.id,
    userEmail: user.email,
    accessToken,
  });
}

export async function revokeInvitation(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: InvitationServiceDeps = {},
): Promise<{ invitationId: string; revoked: true }> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const invitationRepo = deps.invitationRepo ?? supabaseInvitationRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(revokeInvitationSchema, rawInput);

  const invitation = await invitationRepo.findById(input.invitationId);
  if (!invitation) {
    throw new NotFoundError("Invitation not found.");
  }

  if (invitation.status !== "pending") {
    throw new ValidationError(
      `Only pending invitations can be revoked (current status: ${invitation.status}).`,
    );
  }

  const isAdmin = await authRepo.isPlatformAdmin(user.id);
  if (!isAdmin) {
    await requireRestaurantRole(
      {
        userId: user.id,
        restaurantId: invitation.restaurantId,
        allowedRoles: ["owner"],
        allowSuspendedRead: false,
      },
      authRepo,
    );
  }

  await invitationRepo.revoke(user.id, input.invitationId);
  return {
    invitationId: input.invitationId,
    revoked: true,
  };
}

export async function listRestaurantInvitations(
  request: Request | null | undefined,
  rawRestaurantId: unknown,
  deps: InvitationServiceDeps = {},
): Promise<InvitationRecord[]> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const invitationRepo = deps.invitationRepo ?? supabaseInvitationRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const restaurantId = parseWithSchema(uuidSchema, rawRestaurantId);

  const allowed = await canAccessRestaurant(
    user.id,
    restaurantId,
    { allowSuspendedRead: true },
    authRepo,
  );
  if (!allowed) {
    throw new AuthorizationError(
      "You do not have permission to view invitations for this restaurant.",
    );
  }

  return invitationRepo.listByRestaurant(restaurantId);
}
