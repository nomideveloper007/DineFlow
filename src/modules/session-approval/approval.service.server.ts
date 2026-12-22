import {
  requireCurrentUser,
  requireRestaurantRole,
  supabaseAuthorizationRepository,
  type AuthorizationRepository,
} from "@/lib/authorization/authorization.server";
import { NotFoundError } from "@/lib/errors/app-error";
import { enforceRateLimit } from "@/lib/security/rate-limit.server";
import { parseWithSchema } from "@/lib/validation/parse";
import {
  supabaseSessionApprovalRepository,
  type SessionApprovalRepository,
} from "./approval.repository.server";
import { listStaffSessionsSchema, staffSessionDecisionSchema } from "./approval.schema";
import type { StaffDecisionResult, StaffSessionReviewItem } from "./approval.types";

export interface SessionApprovalDeps {
  authRepo?: AuthorizationRepository | undefined;
  approvalRepo?: SessionApprovalRepository | undefined;
}

export async function listSessionsForStaffReview(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: SessionApprovalDeps = {},
): Promise<StaffSessionReviewItem[]> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const approvalRepo = deps.approvalRepo ?? supabaseSessionApprovalRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(listStaffSessionsSchema, rawInput);

  const isAdmin = await authRepo.isPlatformAdmin(user.id);
  if (!isAdmin) {
    await requireRestaurantRole(
      {
        userId: user.id,
        restaurantId: input.restaurantId,
        allowedRoles: ["owner", "manager", "staff"],
        allowSuspendedRead: true,
      },
      authRepo,
    );
  }

  return approvalRepo.listSessionsForReview({
    restaurantId: input.restaurantId,
    branchId: input.branchId,
    statusFilter: input.statusFilter,
  });
}

export async function decideSuspiciousSession(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: SessionApprovalDeps = {},
): Promise<StaffDecisionResult> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const approvalRepo = deps.approvalRepo ?? supabaseSessionApprovalRepository;

  const { user } = await requireCurrentUser(request, authRepo);
  enforceRateLimit({
    bucket: "staff:session-decision",
    key: user.id,
    limit: 60,
    windowMs: 60_000,
  });

  const input = parseWithSchema(staffSessionDecisionSchema, rawInput);
  const target = await approvalRepo.findSessionOwnership(input.sessionId);
  if (!target) {
    throw new NotFoundError("Guest session not found.");
  }

  const isAdmin = await authRepo.isPlatformAdmin(user.id);
  if (!isAdmin) {
    await requireRestaurantRole(
      {
        userId: user.id,
        restaurantId: target.restaurantId,
        allowedRoles: ["owner", "manager", "staff"],
        allowSuspendedRead: false,
      },
      authRepo,
    );
  }

  return approvalRepo.decideSessionAtomic({
    actorId: user.id,
    sessionId: input.sessionId,
    decision: input.decision,
    note: input.note,
  });
}
