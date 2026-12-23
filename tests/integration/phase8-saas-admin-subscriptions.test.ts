import { beforeEach, describe, expect, it } from "vitest";
import { AuthorizationError, ConflictError, NotFoundError } from "@/lib/errors/app-error";
import { resetRateLimits } from "@/lib/security/rate-limit.server";
import { acceptInvitation } from "@/modules/invitations/invitation.service.server";
import { createRestaurant } from "@/modules/restaurants/restaurant.service.server";
import type { SubscriptionRepository } from "@/modules/subscriptions/subscription.repository.server";
import {
  assignRestaurantSubscription,
  createSubscriptionPlan,
  getOwnerSubscriptionOverview,
  reviewSubscriptionPayment,
  submitManualSubscriptionPayment,
} from "@/modules/subscriptions/subscription.service.server";
import type {
  RestaurantSubscriptionView,
  RestaurantUsageCounts,
  SubscriptionPaymentView,
  SubscriptionPlanView,
} from "@/modules/subscriptions/subscription.types";
import { InMemoryPhase3Harness } from "../helpers/in-memory-phase3";

class InMemoryPhase8SubRepo implements SubscriptionRepository {
  plans = new Map<string, SubscriptionPlanView>();
  subscriptions = new Map<string, RestaurantSubscriptionView>();
  payments = new Map<string, SubscriptionPaymentView>();
  idempotency = new Map<string, string>();
  usageByRest = new Map<string, RestaurantUsageCounts>();
  audits: { action: string; restaurantId: string | null }[] = [];
  seq = 0;

  async listPlans(includeInactive = true) {
    return Array.from(this.plans.values()).filter((p) => includeInactive || p.isActive);
  }
  async findPlanById(planId: string) {
    return this.plans.get(planId) ?? null;
  }
  async createPlan(input: Parameters<SubscriptionRepository["createPlan"]>[0]) {
    this.seq += 1;
    const id = `11111111-0000-4000-8000-${String(this.seq).padStart(12, "0")}`;
    const now = new Date().toISOString();
    const plan: SubscriptionPlanView = {
      id,
      ...input,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    this.plans.set(id, plan);
    return plan;
  }
  async updatePlan(planId: string): Promise<SubscriptionPlanView> {
    const plan = this.plans.get(planId);
    if (!plan) throw new NotFoundError("Plan not found.");
    return plan;
  }
  async listSubscriptions() {
    return Array.from(this.subscriptions.values());
  }
  async findSubscriptionByRestaurantId(restaurantId: string) {
    return this.subscriptions.get(restaurantId) ?? null;
  }
  async getRestaurantUsageCounts(restaurantId: string) {
    return this.usageByRest.get(restaurantId) ?? { branches: 1, tables: 5, menuItems: 10, staff: 3 };
  }
  async upsertSubscription(input: Parameters<SubscriptionRepository["upsertSubscription"]>[0]) {
    const plan = this.plans.get(input.planId)!;
    const now = new Date().toISOString();
    const existing = this.subscriptions.get(input.restaurantId);
    const id = existing?.id ?? `22222222-0000-4000-8000-${String(++this.seq).padStart(12, "0")}`;
    const sub: RestaurantSubscriptionView = {
      id,
      restaurantId: input.restaurantId,
      restaurantName: "Restaurant",
      restaurantSlug: "restaurant",
      restaurantStatus: "active",
      planId: plan.id,
      planCode: plan.code,
      planName: plan.name,
      monthlyPricePkr: plan.monthlyPricePkr,
      yearlyPricePkr: plan.yearlyPricePkr,
      billingCycle: input.billingCycle,
      status: input.status,
      effectiveStatus: input.status,
      trialEndsAt: input.trialEndsAt,
      currentPeriodStart: input.currentPeriodStart,
      currentPeriodEnd: input.currentPeriodEnd,
      gracePeriodEndsAt: input.gracePeriodEndsAt,
      cancelledAt: input.cancelledAt,
      cancelReason: input.cancelReason,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    this.subscriptions.set(input.restaurantId, sub);
    return sub;
  }
  async listSubscriptionPayments(restaurantId?: string) {
    return Array.from(this.payments.values()).filter(
      (p) => !restaurantId || p.restaurantId === restaurantId,
    );
  }
  async createSubscriptionPayment(
    input: Parameters<SubscriptionRepository["createSubscriptionPayment"]>[0],
  ) {
    const k = `${input.restaurantId}:${input.idempotencyKey}`;
    const existingId = this.idempotency.get(k);
    if (existingId) {
      return { payment: this.payments.get(existingId)!, deduplicated: true };
    }
    const id = `33333333-0000-4000-8000-${String(++this.seq).padStart(12, "0")}`;
    const plan = this.plans.get(input.planId)!;
    const pay: SubscriptionPaymentView = {
      id,
      restaurantId: input.restaurantId,
      restaurantName: "Restaurant",
      subscriptionId: input.subscriptionId,
      planId: input.planId,
      planName: plan.name,
      billingCycle: input.billingCycle,
      submittedAmountPkr: input.submittedAmountPkr,
      verifiedAmountPkr: null,
      paymentMethod: input.paymentMethod,
      paymentReference: input.paymentReference,
      proofNote: input.proofNote,
      status: "pending_verification",
      submittedBy: input.submittedBy,
      submittedByName: "Owner",
      submittedAt: new Date().toISOString(),
      reviewedBy: null,
      reviewedByName: null,
      reviewedAt: null,
      rejectionReason: null,
    };
    this.payments.set(id, pay);
    this.idempotency.set(k, id);
    return { payment: pay, deduplicated: false };
  }
  async reviewSubscriptionPaymentAtomic(
    input: Parameters<SubscriptionRepository["reviewSubscriptionPaymentAtomic"]>[0],
  ) {
    const pay = this.payments.get(input.paymentId);
    if (!pay) throw new NotFoundError("Payment not found.");
    if (pay.status !== "pending_verification") {
      throw new ConflictError("This subscription payment has already been reviewed.");
    }
    const sub = this.subscriptions.get(pay.restaurantId)!;
    if (input.decision === "approved") {
      this.payments.set(pay.id, {
        ...pay,
        status: "approved",
        verifiedAmountPkr: input.verifiedAmountPkr ?? pay.submittedAmountPkr,
        reviewedBy: input.adminId,
        reviewedAt: new Date().toISOString(),
      });
      this.subscriptions.set(pay.restaurantId, {
        ...sub,
        planId: pay.planId,
        status: "active",
        effectiveStatus: "active",
      });
      this.audits.push({ action: "subscription.payment_approved", restaurantId: pay.restaurantId });
    } else {
      this.payments.set(pay.id, {
        ...pay,
        status: "rejected",
        rejectionReason: input.rejectionReason ?? null,
        reviewedBy: input.adminId,
        reviewedAt: new Date().toISOString(),
      });
      this.audits.push({ action: "subscription.payment_rejected", restaurantId: pay.restaurantId });
    }
    return { paymentId: pay.id, newStatus: input.decision, subscriptionId: sub.id };
  }
  async recordAuditLog(input: Parameters<SubscriptionRepository["recordAuditLog"]>[0]) {
    this.audits.push({ action: input.action, restaurantId: input.restaurantId });
  }
}

describe("DineFlow Phase 8 — SaaS Admin, Subscriptions, Manual Payments & Security", () => {
  let p3: InMemoryPhase3Harness;
  let subRepo: InMemoryPhase8SubRepo;
  let superAdmin: ReturnType<InMemoryPhase3Harness["base"]["registerUser"]>;
  let ownerA: ReturnType<InMemoryPhase3Harness["base"]["registerUser"]>;
  let ownerB: ReturnType<InMemoryPhase3Harness["base"]["registerUser"]>;
  let tenantA: { restaurantId: string };
  let tenantB: { restaurantId: string };

  beforeEach(async () => {
    resetRateLimits();
    p3 = new InMemoryPhase3Harness();
    subRepo = new InMemoryPhase8SubRepo();

    superAdmin = p3.base.registerUser({
      email: "superadmin@dineflow.io",
      fullName: "Platform Admin",
      isPlatformAdmin: true,
    });
    ownerA = p3.base.registerUser({ email: "owner-a@spice.com", fullName: "Owner A" });
    ownerB = p3.base.registerUser({ email: "owner-b@ocean.com", fullName: "Owner B" });

    const resA = await createRestaurant(
      superAdmin.request(),
      {
        name: "Spice Garden",
        slug: "spice-garden",
        email: "contact@spice.com",
        phone: "+92 21 35870000",
        address: "Clifton, Karachi",
        ownerEmail: "owner-a@spice.com",
        branchName: "Main Branch",
        branchAddress: "Block 4",
        latitude: 31.5,
        longitude: 74.3,
        geofenceRadiusM: 100,
        timezone: "Asia/Karachi",
      },
      {
        authRepo: p3.base.authRepo,
        restaurantRepo: p3.base.restaurantRepo,
        sendEmail: p3.base.sendEmail,
      },
    );
    await acceptInvitation(
      ownerA.request(),
      { token: new URL(resA.emailDelivery.inviteUrl).searchParams.get("token")! },
      { authRepo: p3.base.authRepo, invitationRepo: p3.base.invitationRepo },
    );

    const resB = await createRestaurant(
      superAdmin.request(),
      {
        name: "Ocean Breeze",
        slug: "ocean-breeze",
        email: "contact@ocean.com",
        phone: "+92 21 35871111",
        address: "DHA, Karachi",
        ownerEmail: "owner-b@ocean.com",
        branchName: "Harbor Branch",
        branchAddress: "Phase 6",
        latitude: 31.5,
        longitude: 74.3,
        geofenceRadiusM: 100,
        timezone: "Asia/Karachi",
      },
      {
        authRepo: p3.base.authRepo,
        restaurantRepo: p3.base.restaurantRepo,
        sendEmail: p3.base.sendEmail,
      },
    );
    await acceptInvitation(
      ownerB.request(),
      { token: new URL(resB.emailDelivery.inviteUrl).searchParams.get("token")! },
      { authRepo: p3.base.authRepo, invitationRepo: p3.base.invitationRepo },
    );

    tenantA = { restaurantId: resA.restaurantId };
    tenantB = { restaurantId: resB.restaurantId };
  });

  it("blocks restaurant owners from Super Admin plan creation, assignment, and payment approval", async () => {
    const deps = { authRepo: p3.base.authRepo, subRepo };

    await expect(
      createSubscriptionPlan(
        ownerA.request(),
        {
          code: "launch",
          name: "Launch",
          monthlyPricePkr: 1499,
          yearlyPricePkr: 14990,
          maxBranches: 1,
          maxTables: 15,
          maxMenuItems: 60,
          maxStaff: 8,
        },
        deps,
      ),
    ).rejects.toThrow(AuthorizationError);

    const plan = await createSubscriptionPlan(
      superAdmin.request(),
      {
        code: "launch",
        name: "Launch",
        monthlyPricePkr: 1499,
        yearlyPricePkr: 14990,
        maxBranches: 1,
        maxTables: 15,
        maxMenuItems: 60,
        maxStaff: 8,
      },
      deps,
    );

    // Owner A submits manual payment (never auto-verified)
    const submitted = await submitManualSubscriptionPayment(
      ownerA.request(),
      {
        restaurantId: tenantA.restaurantId,
        planId: plan.id,
        billingCycle: "monthly",
        paymentMethod: "bank_transfer",
        submittedAmountPkr: 1499,
        paymentReference: "HBL-TXN-112233",
        idempotencyKey: "sub_pay_idempotency_001",
      },
      deps,
    );
    expect(submitted.payment.status).toBe("pending_verification");

    // Owner A cannot approve their own payment
    await expect(
      reviewSubscriptionPayment(
        ownerA.request(),
        {
          paymentId: submitted.payment.id,
          decision: "approved",
          verifiedAmountPkr: 1499,
        },
        deps,
      ),
    ).rejects.toThrow(AuthorizationError);

    // Super Admin approves -> activates subscription + records audit; duplicate approval fails
    const approved = await reviewSubscriptionPayment(
      superAdmin.request(),
      {
        paymentId: submitted.payment.id,
        decision: "approved",
        verifiedAmountPkr: 1499,
      },
      deps,
    );
    expect(approved.newStatus).toBe("approved");
    expect(subRepo.audits.some((a) => a.action === "subscription.payment_approved")).toBe(true);

    await expect(
      reviewSubscriptionPayment(
        superAdmin.request(),
        {
          paymentId: submitted.payment.id,
          decision: "approved",
          verifiedAmountPkr: 1499,
        },
        deps,
      ),
    ).rejects.toThrow(ConflictError);
  });

  it("blocks plan downgrade above usage limits and enforces cross-tenant subscription isolation", async () => {
    const deps = { authRepo: p3.base.authRepo, subRepo };

    const launch = await createSubscriptionPlan(
      superAdmin.request(),
      {
        code: "launch",
        name: "Launch",
        monthlyPricePkr: 1499,
        yearlyPricePkr: 14990,
        maxBranches: 1,
        maxTables: 15,
        maxMenuItems: 60,
        maxStaff: 8,
      },
      deps,
    );

    subRepo.usageByRest.set(tenantA.restaurantId, {
      branches: 3,
      tables: 20,
      menuItems: 50,
      staff: 5,
    });

    await expect(
      assignRestaurantSubscription(
        superAdmin.request(),
        {
          restaurantId: tenantA.restaurantId,
          planId: launch.id,
          billingCycle: "monthly",
        },
        deps,
      ),
    ).rejects.toThrow(ConflictError);

    // Cross-tenant isolation: Owner B cannot view Tenant A subscription
    await expect(
      getOwnerSubscriptionOverview(ownerB.request(), tenantA.restaurantId, deps),
    ).rejects.toThrow(AuthorizationError);
  });
});
