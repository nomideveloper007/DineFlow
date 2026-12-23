import { getPublicAppUrl } from "@/config/env.server";
import {
  requireCurrentUser,
  requireRestaurantRole,
  supabaseAuthorizationRepository,
  type AuthorizationRepository,
} from "@/lib/authorization/authorization.server";
import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors/app-error";
import { generateInvitationToken, hashInvitationToken } from "@/lib/security/tokens.server";
import { parseWithSchema } from "@/lib/validation/parse";
import { supabaseKitchenRepository, type KitchenRepository } from "@/modules/kitchen/kitchen.repository.server";
import { getStaffCapabilities, isKitchenStaffRole } from "./staff-permissions";
import { supabaseStaffRepository, type StaffRepository } from "./staff.repository.server";
import {
  acceptStaffInvitationSchema,
  assignTablesSchema,
  createStaffInvitationSchema,
  createStaffMemberSchema,
  removeStaffMemberSchema,
  revokeStaffInvitationSchema,
  unassignTableSchema,
  updateStaffMemberSchema,
  waiterMarkOrderServedSchema,
} from "./staff.schema";
import type {
  CreateStaffInvitationResult,
  KitchenPortalContext,
  StaffActivityLogView,
  StaffInvitationValidationView,
  StaffInvitationView,
  StaffRecordView,
  TableAssignmentSlotView,
  WaiterDashboardPayload,
} from "./staff.types";

export interface StaffServiceDeps {
  authRepo?: AuthorizationRepository | undefined;
  staffRepo?: StaffRepository | undefined;
  kitchenRepo?: KitchenRepository | undefined;
  now?: (() => Date) | undefined;
}

export async function listRestaurantStaff(
  request: Request | null | undefined,
  restaurantId: string,
  deps: StaffServiceDeps = {},
): Promise<StaffRecordView[]> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const staffRepo = deps.staffRepo ?? supabaseStaffRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  await requireRestaurantRole(
    {
      userId: user.id,
      restaurantId,
      allowedRoles: ["owner", "manager"],
      allowSuspendedRead: true,
    },
    authRepo,
  );

  return staffRepo.listStaff(restaurantId);
}

export async function createStaffMember(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: StaffServiceDeps = {},
): Promise<StaffRecordView> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const staffRepo = deps.staffRepo ?? supabaseStaffRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(createStaffMemberSchema, rawInput);

  await requireRestaurantRole(
    {
      userId: user.id,
      restaurantId: input.restaurantId,
      allowedRoles: ["owner", "manager"],
    },
    authRepo,
  );

  // Verify all branchIds belong to this restaurant
  const branches = await staffRepo.getBranchesForRestaurant(input.restaurantId);
  const validBranchIds = new Set(branches.map((b) => b.id));
  for (const bId of input.branchIds) {
    if (!validBranchIds.has(bId)) {
      throw new AuthorizationError("Selected branch does not belong to this restaurant.");
    }
  }

  let targetUser = await staffRepo.findAuthUserByEmail(input.email);
  let mustChangePassword = false;

  if (!targetUser) {
    if (!input.temporaryPassword) {
      throw new ValidationError(
        "Provide a temporary password (min 8 chars) or send a staff invitation link instead.",
      );
    }
    mustChangePassword = true;
    targetUser = await staffRepo.createAuthUserWithTempPassword({
      email: input.email,
      password: input.temporaryPassword,
      fullName: input.fullName,
      mustChangePassword: true,
    });
  } else {
    const existingStaff = await staffRepo.findStaffByUserId(input.restaurantId, targetUser.id);
    if (existingStaff) {
      throw new ConflictError("This email is already registered as staff in this restaurant.");
    }
  }

  const created = await staffRepo.upsertStaffAndMembership({
    restaurantId: input.restaurantId,
    userId: targetUser.id,
    fullName: input.fullName,
    email: input.email,
    staffRole: input.staffRole,
    status: input.status,
    mustChangePassword,
    branchIds: input.branchIds,
    actorId: user.id,
  });

  await staffRepo.recordStaffActivity({
    restaurantId: input.restaurantId,
    branchId: input.branchIds[0] ?? null,
    staffId: created.id,
    actorId: user.id,
    action: "staff.created",
    entityType: "restaurant_staff",
    entityId: created.id,
    metadata: { staffRole: input.staffRole, status: input.status },
  });

  return created;
}

export async function updateStaffMember(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: StaffServiceDeps = {},
): Promise<StaffRecordView> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const staffRepo = deps.staffRepo ?? supabaseStaffRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(updateStaffMemberSchema, rawInput);

  await requireRestaurantRole(
    {
      userId: user.id,
      restaurantId: input.restaurantId,
      allowedRoles: ["owner", "manager"],
    },
    authRepo,
  );

  if (input.branchIds) {
    const branches = await staffRepo.getBranchesForRestaurant(input.restaurantId);
    const validBranchIds = new Set(branches.map((b) => b.id));
    for (const bId of input.branchIds) {
      if (!validBranchIds.has(bId)) {
        throw new AuthorizationError("Selected branch does not belong to this restaurant.");
      }
    }
  }

  const existing = await staffRepo.findStaffById(input.restaurantId, input.staffId);
  if (!existing) throw new NotFoundError("Staff member not found.");

  const updated = await staffRepo.updateStaffAndMembership({
    restaurantId: input.restaurantId,
    staffId: input.staffId,
    fullName: input.fullName,
    staffRole: input.staffRole,
    status: input.status,
    branchIds: input.branchIds,
  });

  if (input.status === "inactive") {
    await staffRepo.unassignAllTablesForStaff(input.restaurantId, input.staffId);
  }

  await staffRepo.recordStaffActivity({
    restaurantId: input.restaurantId,
    staffId: updated.id,
    actorId: user.id,
    action:
      input.status && input.status !== existing.status
        ? `staff.${input.status}`
        : "staff.updated",
    entityType: "restaurant_staff",
    entityId: updated.id,
    metadata: {
      previousRole: existing.staffRole,
      newRole: updated.staffRole,
      previousStatus: existing.status,
      newStatus: updated.status,
    },
  });

  return updated;
}

export async function removeStaffMember(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: StaffServiceDeps = {},
): Promise<{ removed: true }> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const staffRepo = deps.staffRepo ?? supabaseStaffRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(removeStaffMemberSchema, rawInput);

  await requireRestaurantRole(
    {
      userId: user.id,
      restaurantId: input.restaurantId,
      allowedRoles: ["owner"],
    },
    authRepo,
  );

  await staffRepo.removeStaffAndMembership(input.restaurantId, input.staffId);
  await staffRepo.recordStaffActivity({
    restaurantId: input.restaurantId,
    staffId: input.staffId,
    actorId: user.id,
    action: "staff.removed",
    entityType: "restaurant_staff",
    entityId: input.staffId,
  });

  return { removed: true };
}

export async function getTableAssignmentsOverview(
  request: Request | null | undefined,
  restaurantId: string,
  branchId?: string | null,
  deps: StaffServiceDeps = {},
): Promise<{
  tables: TableAssignmentSlotView[];
  waiters: StaffRecordView[];
}> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const staffRepo = deps.staffRepo ?? supabaseStaffRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  await requireRestaurantRole(
    {
      userId: user.id,
      restaurantId,
      allowedRoles: ["owner", "manager"],
      allowSuspendedRead: true,
    },
    authRepo,
  );

  const [tables, allStaff] = await Promise.all([
    staffRepo.getTablesWithAssignments(restaurantId, branchId),
    staffRepo.listStaff(restaurantId),
  ]);

  const waiters = allStaff.filter(
    (s) =>
      s.status === "active" &&
      ["waiter", "floor_staff", "cashier", "restaurant_manager"].includes(s.staffRole),
  );

  return { tables, waiters };
}

export async function assignTablesToStaff(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: StaffServiceDeps = {},
): Promise<{ assignedCount: number }> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const staffRepo = deps.staffRepo ?? supabaseStaffRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(assignTablesSchema, rawInput);

  await requireRestaurantRole(
    {
      userId: user.id,
      restaurantId: input.restaurantId,
      allowedRoles: ["owner", "manager"],
    },
    authRepo,
  );

  const staff = await staffRepo.findStaffById(input.restaurantId, input.staffId);
  if (!staff || staff.status !== "active") {
    throw new ValidationError("Tables can only be assigned to active staff members.");
  }

  if (!staff.branchIds.includes(input.branchId)) {
    throw new AuthorizationError("Staff member does not have access to this branch.");
  }

  const branchTables = await staffRepo.getTablesWithAssignments(input.restaurantId, input.branchId);
  const validTableIds = new Set(branchTables.map((t) => t.tableId));
  for (const tId of input.tableIds) {
    if (!validTableIds.has(tId)) {
      throw new AuthorizationError("One or more tables do not belong to this branch.");
    }
  }

  await staffRepo.assignTables({
    restaurantId: input.restaurantId,
    branchId: input.branchId,
    staffId: input.staffId,
    tableIds: input.tableIds,
    assignedBy: user.id,
  });

  await staffRepo.recordStaffActivity({
    restaurantId: input.restaurantId,
    branchId: input.branchId,
    staffId: input.staffId,
    actorId: user.id,
    action: "table.assigned",
    entityType: "staff_table_assignment",
    entityId: input.staffId,
    metadata: { tableIds: input.tableIds },
  });

  return { assignedCount: input.tableIds.length };
}

export async function unassignTableFromStaff(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: StaffServiceDeps = {},
): Promise<{ unassigned: true }> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const staffRepo = deps.staffRepo ?? supabaseStaffRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(unassignTableSchema, rawInput);

  await requireRestaurantRole(
    {
      userId: user.id,
      restaurantId: input.restaurantId,
      allowedRoles: ["owner", "manager"],
    },
    authRepo,
  );

  await staffRepo.unassignTable(input.restaurantId, input.tableId);
  await staffRepo.recordStaffActivity({
    restaurantId: input.restaurantId,
    actorId: user.id,
    action: "table.unassigned",
    entityType: "restaurant_table",
    entityId: input.tableId,
  });

  return { unassigned: true };
}

export async function createStaffInvitationLink(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: StaffServiceDeps = {},
): Promise<CreateStaffInvitationResult> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const staffRepo = deps.staffRepo ?? supabaseStaffRepository;
  const now = deps.now ? deps.now() : new Date();

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(createStaffInvitationSchema, rawInput);

  await requireRestaurantRole(
    {
      userId: user.id,
      restaurantId: input.restaurantId,
      allowedRoles: ["owner", "manager"],
    },
    authRepo,
  );

  const branches = await staffRepo.getBranchesForRestaurant(input.restaurantId);
  if (!branches.some((b) => b.id === input.branchId)) {
    throw new AuthorizationError("Selected branch does not belong to this restaurant.");
  }

  // Prevent duplicate pending invitation for same email & restaurant
  const existingInvites = await staffRepo.listInvitations(input.restaurantId);
  if (
    existingInvites.some(
      (i) => i.email.toLowerCase() === input.email && i.status === "pending",
    )
  ) {
    throw new ConflictError("A pending invitation already exists for this email address.");
  }

  const { rawToken, tokenHash, expiresAt } = generateInvitationToken(72, now);
  const invitation = await staffRepo.createStaffInvitation({
    restaurantId: input.restaurantId,
    branchId: input.branchId,
    email: input.email,
    staffRole: input.staffRole,
    tokenHash,
    expiresAt,
    createdBy: user.id,
  });

  const baseUrl = getPublicAppUrl(request?.url);
  const inviteUrl = `${baseUrl}/kitchen/invite/${encodeURIComponent(rawToken)}`;

  await staffRepo.recordStaffActivity({
    restaurantId: input.restaurantId,
    branchId: input.branchId,
    actorId: user.id,
    action: "staff.invitation_created",
    entityType: "staff_invitation",
    entityId: invitation.id,
    metadata: { email: input.email, staffRole: input.staffRole },
  });

  return { invitation, inviteUrl };
}

export async function listStaffInvitations(
  request: Request | null | undefined,
  restaurantId: string,
  deps: StaffServiceDeps = {},
): Promise<StaffInvitationView[]> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const staffRepo = deps.staffRepo ?? supabaseStaffRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  await requireRestaurantRole(
    {
      userId: user.id,
      restaurantId,
      allowedRoles: ["owner", "manager"],
      allowSuspendedRead: true,
    },
    authRepo,
  );

  return staffRepo.listInvitations(restaurantId);
}

export async function revokeStaffInvitation(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: StaffServiceDeps = {},
): Promise<{ revoked: true }> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const staffRepo = deps.staffRepo ?? supabaseStaffRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(revokeStaffInvitationSchema, rawInput);

  await requireRestaurantRole(
    {
      userId: user.id,
      restaurantId: input.restaurantId,
      allowedRoles: ["owner", "manager"],
    },
    authRepo,
  );

  await staffRepo.revokeInvitation(input.restaurantId, input.invitationId);
  await staffRepo.recordStaffActivity({
    restaurantId: input.restaurantId,
    actorId: user.id,
    action: "staff.invitation_revoked",
    entityType: "staff_invitation",
    entityId: input.invitationId,
  });

  return { revoked: true };
}

export async function validateStaffInvitationToken(
  token: string,
  deps: StaffServiceDeps = {},
): Promise<StaffInvitationValidationView> {
  const staffRepo = deps.staffRepo ?? supabaseStaffRepository;
  const now = deps.now ? deps.now() : new Date();

  let tokenHash: string;
  try {
    tokenHash = hashInvitationToken(token);
  } catch {
    return { valid: false, reason: "invalid", message: "Invitation link is invalid." };
  }

  const inv = await staffRepo.findInvitationByTokenHash(tokenHash);
  if (!inv) {
    return { valid: false, reason: "invalid", message: "Invitation link was not found." };
  }
  if (inv.revokedAt) {
    return {
      valid: false,
      reason: "revoked",
      message: "This invitation was revoked by the restaurant owner.",
    };
  }
  if (inv.acceptedAt) {
    return {
      valid: false,
      reason: "accepted",
      message: "This invitation has already been used.",
    };
  }
  if (new Date(inv.expiresAt).getTime() <= now.getTime()) {
    return {
      valid: false,
      reason: "expired",
      message: "This invitation link has expired. Ask the owner for a new link.",
    };
  }

  return {
    valid: true,
    message: "Invitation is valid.",
    invitation: {
      restaurantId: inv.restaurantId,
      restaurantName: inv.restaurantName,
      branchId: inv.branchId,
      branchName: inv.branchName,
      email: inv.email,
      staffRole: inv.staffRole,
      expiresAt: inv.expiresAt,
    },
  };
}

export async function acceptStaffInvitation(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: StaffServiceDeps = {},
): Promise<{ redirectTo: string; restaurantId: string; staffRole: string }> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const staffRepo = deps.staffRepo ?? supabaseStaffRepository;
  const now = deps.now ? deps.now() : new Date();

  const input = parseWithSchema(acceptStaffInvitationSchema, rawInput);
  const validation = await validateStaffInvitationToken(input.token, { staffRepo, now: () => now });
  if (!validation.valid || !validation.invitation) {
    throw new ValidationError(validation.message);
  }

  const inv = await staffRepo.findInvitationByTokenHash(hashInvitationToken(input.token));
  if (!inv) throw new NotFoundError("Invitation not found.");

  // Check if user is already signed in or needs account creation
  let userId: string;
  let userEmail: string;
  let fullName = input.fullName ?? inv.email.split("@")[0] ?? "Staff Member";

  const authHeader = request?.headers.get("authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const { user } = await requireCurrentUser(request, authRepo);
    if (user.email.toLowerCase() !== inv.email.toLowerCase()) {
      throw new AuthorizationError(
        `This invitation is bound to ${inv.email}. Sign out or sign in with ${inv.email} to accept.`,
      );
    }
    userId = user.id;
    userEmail = user.email;
    fullName = input.fullName ?? (user.fullName || fullName);
  } else {
    const existingAuth = await staffRepo.findAuthUserByEmail(inv.email);
    if (existingAuth) {
      throw new ValidationError(
        `An account already exists for ${inv.email}. Please sign in with that email first to accept this invitation.`,
      );
    }
    if (!input.password || !input.fullName) {
      throw new ValidationError("Please enter your full name and create a password.");
    }
    const createdUser = await staffRepo.createAuthUserWithTempPassword({
      email: inv.email,
      password: input.password,
      fullName: input.fullName,
      mustChangePassword: false,
    });
    userId = createdUser.id;
    userEmail = createdUser.email;
  }

  const marked = await staffRepo.markInvitationAccepted(inv.id);
  if (!marked) {
    throw new ConflictError("This invitation has already been accepted or revoked.");
  }

  const staff = await staffRepo.upsertStaffAndMembership({
    restaurantId: inv.restaurantId,
    userId,
    fullName,
    email: userEmail,
    staffRole: inv.staffRole,
    status: "active",
    mustChangePassword: false,
    branchIds: [inv.branchId],
    actorId: userId,
  });

  await staffRepo.recordStaffActivity({
    restaurantId: inv.restaurantId,
    branchId: inv.branchId,
    staffId: staff.id,
    actorId: userId,
    action: "staff.invitation_accepted",
    entityType: "staff_invitation",
    entityId: inv.id,
    metadata: { staffRole: inv.staffRole },
  });

  const redirectTo = isKitchenStaffRole(inv.staffRole)
    ? "/kitchen/dashboard"
    : "/staff/dashboard";

  return {
    redirectTo,
    restaurantId: inv.restaurantId,
    staffRole: inv.staffRole,
  };
}

export async function listStaffActivityLogs(
  request: Request | null | undefined,
  restaurantId: string,
  deps: StaffServiceDeps = {},
): Promise<StaffActivityLogView[]> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const staffRepo = deps.staffRepo ?? supabaseStaffRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  await requireRestaurantRole(
    {
      userId: user.id,
      restaurantId,
      allowedRoles: ["owner", "manager"],
      allowSuspendedRead: true,
    },
    authRepo,
  );

  return staffRepo.listStaffActivityLogs(restaurantId);
}

export async function getWaiterDashboard(
  request: Request | null | undefined,
  deps: StaffServiceDeps = {},
): Promise<WaiterDashboardPayload> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const staffRepo = deps.staffRepo ?? supabaseStaffRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const memberships = await staffRepo.listUserStaffMemberships(user.id);

  const floorMembership = memberships.find((m) => {
    const caps = getStaffCapabilities(m.staff.staffRole);
    return caps.isWaiterPortalRole && m.staff.status === "active";
  });

  if (!floorMembership) {
    throw new AuthorizationError(
      "No active floor or waiter staff assignment is linked to your account.",
    );
  }

  const { staff, restaurantName, restaurantSlug } = floorMembership;
  const allTables = await staffRepo.getTablesWithAssignments(staff.restaurantId);
  const assignedTables = allTables.filter((t) => t.assignedStaffId === staff.id);
  const assignedTableIds = assignedTables.map((t) => t.tableId);

  const activeOrders = await staffRepo.listActiveOrdersForTables(
    staff.restaurantId,
    assignedTableIds,
  );

  return {
    staff,
    restaurantName,
    restaurantSlug,
    branchNames: staff.branchNames,
    assignedTables,
    activeOrders,
    readyToServeCount: activeOrders.filter((o) => o.status === "ready").length,
  };
}

export async function markWaiterOrderServed(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: StaffServiceDeps = {},
): Promise<{ served: true }> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const staffRepo = deps.staffRepo ?? supabaseStaffRepository;
  const kitchenRepo = deps.kitchenRepo ?? supabaseKitchenRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(waiterMarkOrderServedSchema, rawInput);

  const memberships = await staffRepo.listUserStaffMemberships(user.id);
  const floorMembership = memberships.find(
    (m) => getStaffCapabilities(m.staff.staffRole).canMarkOrderServed && m.staff.status === "active",
  );

  if (!floorMembership) {
    throw new AuthorizationError("Waiter or floor staff access is required.");
  }

  const { staff } = floorMembership;
  const order = await kitchenRepo.findOrderById(staff.restaurantId, input.orderId);
  if (!order) {
    throw new NotFoundError("Order was not found in your restaurant.");
  }

  if (
    staff.staffRole !== "restaurant_manager" &&
    !staff.assignedTableIds.includes(order.tableId)
  ) {
    throw new AuthorizationError("You can only serve orders for tables assigned to you.");
  }

  if (order.status !== "ready") {
    throw new ValidationError("Only orders marked Ready by the kitchen can be served.");
  }

  await kitchenRepo.transitionOrderStatusAtomic({
    restaurantId: staff.restaurantId,
    orderId: order.id,
    actorId: user.id,
    newStatus: "served",
    expectedCurrentStatus: "ready",
  });

  await staffRepo.recordStaffActivity({
    restaurantId: staff.restaurantId,
    branchId: order.branchId,
    staffId: staff.id,
    actorId: user.id,
    action: "order.marked_served",
    entityType: "order",
    entityId: order.id,
  });

  return { served: true };
}

export async function resolveKitchenPortalContext(
  request: Request | null | undefined,
  deps: StaffServiceDeps = {},
): Promise<KitchenPortalContext> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const staffRepo = deps.staffRepo ?? supabaseStaffRepository;

  const { user } = await requireCurrentUser(request, authRepo);

  // First check explicit restaurant_staff records
  const staffMemberships = await staffRepo.listUserStaffMemberships(user.id);
  const kitchenStaff = staffMemberships.find(
    (m) => getStaffCapabilities(m.staff.staffRole).isKitchenPortalRole && m.staff.status === "active",
  );

  if (kitchenStaff) {
    return {
      restaurantId: kitchenStaff.staff.restaurantId,
      restaurantName: kitchenStaff.restaurantName,
      restaurantSlug: kitchenStaff.restaurantSlug,
      restaurantStatus: kitchenStaff.restaurantStatus,
      staffRole: kitchenStaff.staff.staffRole,
      branchIds: kitchenStaff.staff.branchIds,
      branchNames: kitchenStaff.staff.branchNames,
      capabilities: getStaffCapabilities(kitchenStaff.staff.staffRole),
    };
  }

  // Fall back to Phase 1 restaurant_members for owners/managers/legacy kitchen users
  const memberships = await authRepo.listUserMemberships(user.id);
  const active = memberships.find(
    (m) => m.status === "active" && ["kitchen", "owner", "manager"].includes(m.role),
  );
  if (!active) {
    throw new AuthorizationError(
      "Active kitchen staff or restaurant manager membership is required.",
    );
  }

  const branches = await staffRepo.getBranchesForRestaurant(active.restaurantId);
  return {
    restaurantId: active.restaurantId,
    restaurantName: active.restaurant.name,
    restaurantSlug: active.restaurant.slug,
    restaurantStatus: active.restaurant.status,
    staffRole:
      active.role === "owner"
        ? "owner"
        : active.role === "manager"
          ? "manager"
          : "kitchen_staff",
    branchIds: branches.map((b) => b.id),
    branchNames: branches.map((b) => b.name),
    capabilities: getStaffCapabilities(
      active.role === "kitchen" ? "kitchen_staff" : "restaurant_manager",
    ),
  };
}
