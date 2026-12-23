import {
  requireCurrentUser,
  requirePlatformAdmin,
  requireRestaurantRole,
  supabaseAuthorizationRepository,
  type AuthorizationRepository,
} from "@/lib/authorization/authorization.server";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors/app-error";
import { parseWithSchema } from "@/lib/validation/parse";
import {
  canTransitionSubscriptionStatus,
  checkPlanUsageDowngrade,
  evaluateSubscriptionEntitlement,
} from "./subscription-lifecycle";
import {
  supabaseSubscriptionRepository,
  type SubscriptionRepository,
} from "./subscription.repository.server";
import {
  assignSubscriptionSchema,
  createSubscriptionPlanSchema,
  reviewSubscriptionPaymentSchema,
  submitSubscriptionPaymentSchema,
  transitionSubscriptionStatusSchema,
  updateSubscriptionPlanSchema,
} from "./subscription.schema";
import type {
  OwnerSubscriptionOverview,
  RestaurantSubscriptionView,
  SubscriptionPaymentView,
  SubscriptionPlanView,
} from "./subscription.types";

export interface SubscriptionServiceDeps {
  authRepo?: AuthorizationRepository | undefined;
  subRepo?: SubscriptionRepository | undefined;
  now?: (() => Date) | undefined;
}

export async function listSubscriptionPlans(
  request: Request | null | undefined,
  includeInactive = true,
  deps: SubscriptionServiceDeps = {},
): Promise<SubscriptionPlanView[]> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const subRepo = deps.subRepo ?? supabaseSubscriptionRepository;
  await requireCurrentUser(request, authRepo);
  return subRepo.listPlans(includeInactive);
}

export async function createSubscriptionPlan(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: SubscriptionServiceDeps = {},
): Promise<SubscriptionPlanView> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const subRepo = deps.subRepo ?? supabaseSubscriptionRepository;
  const admin = await requirePlatformAdmin(request, authRepo);
  const input = parseWithSchema(createSubscriptionPlanSchema, rawInput);

  const created = await subRepo.createPlan(input);
  await subRepo.recordAuditLog({
    restaurantId: null,
    actorId: admin.id,
    action: "subscription_plan.created",
    entityType: "subscription_plan",
    entityId: created.id,
    metadata: { code: created.code, monthlyPricePkr: created.monthlyPricePkr },
  });
  return created;
}

export async function updateSubscriptionPlan(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: SubscriptionServiceDeps = {},
): Promise<SubscriptionPlanView> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const subRepo = deps.subRepo ?? supabaseSubscriptionRepository;
  const admin = await requirePlatformAdmin(request, authRepo);
  const input = parseWithSchema(updateSubscriptionPlanSchema, rawInput);

  const updated = await subRepo.updatePlan(input.planId, {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
    ...(input.monthlyPricePkr !== undefined ? { monthlyPricePkr: input.monthlyPricePkr } : {}),
    ...(input.yearlyPricePkr !== undefined ? { yearlyPricePkr: input.yearlyPricePkr } : {}),
    ...(input.maxBranches !== undefined ? { maxBranches: input.maxBranches } : {}),
    ...(input.maxTables !== undefined ? { maxTables: input.maxTables } : {}),
    ...(input.maxMenuItems !== undefined ? { maxMenuItems: input.maxMenuItems } : {}),
    ...(input.maxStaff !== undefined ? { maxStaff: input.maxStaff } : {}),
    ...(input.trialDays !== undefined ? { trialDays: input.trialDays } : {}),
    ...(input.gracePeriodDays !== undefined ? { gracePeriodDays: input.gracePeriodDays } : {}),
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    ...(input.features !== undefined ? { features: input.features } : {}),
  });

  await subRepo.recordAuditLog({
    restaurantId: null,
    actorId: admin.id,
    action: "subscription_plan.updated",
    entityType: "subscription_plan",
    entityId: updated.id,
    metadata: { code: updated.code, isActive: updated.isActive },
  });
  return updated;
}

export async function listAllSubscriptions(
  request: Request | null | undefined,
  deps: SubscriptionServiceDeps = {},
): Promise<RestaurantSubscriptionView[]> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const subRepo = deps.subRepo ?? supabaseSubscriptionRepository;
  await requirePlatformAdmin(request, authRepo);
  return subRepo.listSubscriptions();
}

export async function assignRestaurantSubscription(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: SubscriptionServiceDeps = {},
): Promise<RestaurantSubscriptionView> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const subRepo = deps.subRepo ?? supabaseSubscriptionRepository;
  const now = deps.now ? deps.now() : new Date();

  const admin = await requirePlatformAdmin(request, authRepo);
  const input = parseWithSchema(assignSubscriptionSchema, rawInput);

  const plan = await subRepo.findPlanById(input.planId);
  if (!plan || !plan.isActive) {
    throw new NotFoundError("Selected subscription plan was not found or is inactive.");
  }

  const usage = await subRepo.getRestaurantUsageCounts(input.restaurantId);
  const downgradeCheck = checkPlanUsageDowngrade(usage, plan);
  if (!downgradeCheck.allowed) {
    throw new ConflictError(
      `Cannot assign ${plan.name} plan: ${downgradeCheck.violations.join(" ")}`,
    );
  }

  const days = input.extendDays
    ? input.extendDays
    : input.startAsTrial
      ? Math.max(1, plan.trialDays)
      : input.billingCycle === "yearly"
        ? 365
        : 30;

  const endAt = new Date(now.getTime() + days * 86_400_000).toISOString();

  const saved = await subRepo.upsertSubscription({
    restaurantId: input.restaurantId,
    planId: plan.id,
    billingCycle: input.billingCycle,
    status: input.startAsTrial ? "trialing" : "active",
    trialEndsAt: input.startAsTrial ? endAt : null,
    currentPeriodStart: now.toISOString(),
    currentPeriodEnd: endAt,
    gracePeriodEndsAt: null,
    cancelledAt: null,
    cancelReason: null,
    assignedBy: admin.id,
  });

  await subRepo.recordAuditLog({
    restaurantId: input.restaurantId,
    actorId: admin.id,
    action: "subscription.plan_assigned",
    entityType: "restaurant_subscription",
    entityId: saved.id,
    metadata: {
      planCode: plan.code,
      billingCycle: input.billingCycle,
      status: saved.status,
    },
  });

  return saved;
}

export async function transitionRestaurantSubscriptionStatus(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: SubscriptionServiceDeps = {},
): Promise<RestaurantSubscriptionView> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const subRepo = deps.subRepo ?? supabaseSubscriptionRepository;
  const now = deps.now ? deps.now() : new Date();

  const admin = await requirePlatformAdmin(request, authRepo);
  const input = parseWithSchema(transitionSubscriptionStatusSchema, rawInput);

  const existing = await subRepo.findSubscriptionByRestaurantId(input.restaurantId);
  if (!existing) {
    throw new NotFoundError("No subscription exists for this restaurant. Assign a plan first.");
  }

  if (!canTransitionSubscriptionStatus(existing.status, input.newStatus)) {
    throw new ValidationError(
      `Cannot transition subscription from "${existing.status}" to "${input.newStatus}".`,
    );
  }

  const plan = await subRepo.findPlanById(existing.planId);
  const graceDays = plan?.gracePeriodDays ?? 7;

  let currentPeriodEnd = existing.currentPeriodEnd;
  if (input.extendDays) {
    const base = Math.max(now.getTime(), new Date(existing.currentPeriodEnd).getTime());
    currentPeriodEnd = new Date(base + input.extendDays * 86_400_000).toISOString();
  }

  const gracePeriodEndsAt =
    input.newStatus === "past_due"
      ? new Date(now.getTime() + graceDays * 86_400_000).toISOString()
      : input.newStatus === "active"
        ? null
        : existing.gracePeriodEndsAt;

  const updated = await subRepo.upsertSubscription({
    restaurantId: existing.restaurantId,
    planId: existing.planId,
    billingCycle: existing.billingCycle,
    status: input.newStatus,
    trialEndsAt: existing.trialEndsAt,
    currentPeriodStart: existing.currentPeriodStart,
    currentPeriodEnd,
    gracePeriodEndsAt,
    cancelledAt: input.newStatus === "cancelled" ? now.toISOString() : null,
    cancelReason: input.newStatus === "cancelled" ? (input.reason ?? null) : null,
    assignedBy: admin.id,
  });

  await subRepo.recordAuditLog({
    restaurantId: existing.restaurantId,
    actorId: admin.id,
    action: `subscription.${input.newStatus}`,
    entityType: "restaurant_subscription",
    entityId: updated.id,
    metadata: {
      previousStatus: existing.status,
      newStatus: input.newStatus,
      reason: input.reason ?? null,
      extendDays: input.extendDays ?? null,
    },
  });

  return updated;
}

export async function listSubscriptionPaymentsAdmin(
  request: Request | null | undefined,
  restaurantId?: string,
  deps: SubscriptionServiceDeps = {},
): Promise<SubscriptionPaymentView[]> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const subRepo = deps.subRepo ?? supabaseSubscriptionRepository;
  await requirePlatformAdmin(request, authRepo);
  return subRepo.listSubscriptionPayments(restaurantId);
}

export async function reviewSubscriptionPayment(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: SubscriptionServiceDeps = {},
): Promise<{ paymentId: string; newStatus: string; subscriptionId: string }> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const subRepo = deps.subRepo ?? supabaseSubscriptionRepository;

  const admin = await requirePlatformAdmin(request, authRepo);
  const input = parseWithSchema(reviewSubscriptionPaymentSchema, rawInput);

  return subRepo.reviewSubscriptionPaymentAtomic({
    paymentId: input.paymentId,
    adminId: admin.id,
    decision: input.decision,
    verifiedAmountPkr: input.verifiedAmountPkr ?? null,
    rejectionReason: input.rejectionReason ?? null,
  });
}

export async function getOwnerSubscriptionOverview(
  request: Request | null | undefined,
  restaurantId: string,
  deps: SubscriptionServiceDeps = {},
): Promise<OwnerSubscriptionOverview> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const subRepo = deps.subRepo ?? supabaseSubscriptionRepository;
  const now = deps.now ? deps.now() : new Date();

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

  const [subscription, availablePlans, usage, payments] = await Promise.all([
    subRepo.findSubscriptionByRestaurantId(restaurantId),
    subRepo.listPlans(false),
    subRepo.getRestaurantUsageCounts(restaurantId),
    subRepo.listSubscriptionPayments(restaurantId),
  ]);

  const plan = subscription ? await subRepo.findPlanById(subscription.planId) : null;
  const entitlement = evaluateSubscriptionEntitlement(subscription, now);

  return {
    subscription,
    plan,
    availablePlans,
    usage,
    entitlement,
    payments,
  };
}

export async function submitManualSubscriptionPayment(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: SubscriptionServiceDeps = {},
): Promise<{ payment: SubscriptionPaymentView; deduplicated: boolean }> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const subRepo = deps.subRepo ?? supabaseSubscriptionRepository;
  const now = deps.now ? deps.now() : new Date();

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(submitSubscriptionPaymentSchema, rawInput);

  await requireRestaurantRole(
    {
      userId: user.id,
      restaurantId: input.restaurantId,
      allowedRoles: ["owner"],
      allowSuspendedRead: true,
    },
    authRepo,
  );

  const plan = await subRepo.findPlanById(input.planId);
  if (!plan || !plan.isActive) {
    throw new NotFoundError("Selected subscription plan was not found.");
  }

  let subscription = await subRepo.findSubscriptionByRestaurantId(input.restaurantId);
  if (!subscription) {
    // Initialize an expired placeholder subscription if none existed yet
    subscription = await subRepo.upsertSubscription({
      restaurantId: input.restaurantId,
      planId: plan.id,
      billingCycle: input.billingCycle,
      status: "expired",
      trialEndsAt: null,
      currentPeriodStart: now.toISOString(),
      currentPeriodEnd: now.toISOString(),
      gracePeriodEndsAt: null,
      cancelledAt: null,
      cancelReason: null,
      assignedBy: user.id,
    });
  }

  const result = await subRepo.createSubscriptionPayment({
    restaurantId: input.restaurantId,
    subscriptionId: subscription.id,
    planId: plan.id,
    billingCycle: input.billingCycle,
    submittedAmountPkr: input.submittedAmountPkr,
    paymentMethod: input.paymentMethod,
    paymentReference: input.paymentReference,
    proofNote: input.proofNote ?? null,
    submittedBy: user.id,
    idempotencyKey: input.idempotencyKey,
  });

  if (!result.deduplicated) {
    await subRepo.recordAuditLog({
      restaurantId: input.restaurantId,
      actorId: user.id,
      action: "subscription.payment_submitted",
      entityType: "subscription_payment",
      entityId: result.payment.id,
      metadata: {
        planCode: plan.code,
        submittedAmountPkr: input.submittedAmountPkr,
        paymentReference: input.paymentReference,
      },
    });
  }

  return result;
}
