import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors/app-error";
import type { Database, Json } from "@/integrations/supabase/types";
import type {
  SubscriptionBillingCycle,
  SubscriptionPaymentMethod,
  SubscriptionPaymentStatus,
  SubscriptionStatus,
} from "@/types/domain";
import { evaluateSubscriptionEntitlement } from "./subscription-lifecycle";
import type {
  RestaurantSubscriptionView,
  RestaurantUsageCounts,
  SubscriptionPaymentView,
  SubscriptionPlanFeatures,
  SubscriptionPlanView,
} from "./subscription.types";

export interface SubscriptionRepository {
  listPlans(includeInactive?: boolean): Promise<SubscriptionPlanView[]>;
  findPlanById(planId: string): Promise<SubscriptionPlanView | null>;
  createPlan(input: {
    code: string;
    name: string;
    description: string | null;
    monthlyPricePkr: number;
    yearlyPricePkr: number;
    maxBranches: number;
    maxTables: number;
    maxMenuItems: number;
    maxStaff: number;
    trialDays: number;
    gracePeriodDays: number;
    features: SubscriptionPlanFeatures;
  }): Promise<SubscriptionPlanView>;
  updatePlan(
    planId: string,
    patch: Partial<{
      name: string;
      description: string | null;
      monthlyPricePkr: number;
      yearlyPricePkr: number;
      maxBranches: number;
      maxTables: number;
      maxMenuItems: number;
      maxStaff: number;
      trialDays: number;
      gracePeriodDays: number;
      isActive: boolean;
      features: SubscriptionPlanFeatures;
    }>,
  ): Promise<SubscriptionPlanView>;
  listSubscriptions(): Promise<RestaurantSubscriptionView[]>;
  findSubscriptionByRestaurantId(restaurantId: string): Promise<RestaurantSubscriptionView | null>;
  getRestaurantUsageCounts(restaurantId: string): Promise<RestaurantUsageCounts>;
  upsertSubscription(input: {
    restaurantId: string;
    planId: string;
    billingCycle: SubscriptionBillingCycle;
    status: SubscriptionStatus;
    trialEndsAt: string | null;
    currentPeriodStart: string;
    currentPeriodEnd: string;
    gracePeriodEndsAt: string | null;
    cancelledAt: string | null;
    cancelReason: string | null;
    assignedBy: string;
  }): Promise<RestaurantSubscriptionView>;
  listSubscriptionPayments(restaurantId?: string): Promise<SubscriptionPaymentView[]>;
  createSubscriptionPayment(input: {
    restaurantId: string;
    subscriptionId: string;
    planId: string;
    billingCycle: SubscriptionBillingCycle;
    submittedAmountPkr: number;
    paymentMethod: SubscriptionPaymentMethod;
    paymentReference: string;
    proofNote: string | null;
    submittedBy: string;
    idempotencyKey: string;
  }): Promise<{ payment: SubscriptionPaymentView; deduplicated: boolean }>;
  reviewSubscriptionPaymentAtomic(input: {
    paymentId: string;
    adminId: string;
    decision: "approved" | "rejected";
    verifiedAmountPkr?: number | null | undefined;
    rejectionReason?: string | null | undefined;
  }): Promise<{ paymentId: string; newStatus: string; subscriptionId: string }>;
  recordAuditLog(input: {
    restaurantId: string | null;
    actorId: string;
    action: string;
    entityType: string;
    entityId: string | null;
    metadata?: Record<string, unknown>;
  }): Promise<void>;
}

function mapPlanRow(row: {
  id: string;
  code: string;
  name: string;
  description: string | null;
  monthly_price_pkr: number;
  yearly_price_pkr: number;
  max_branches: number;
  max_tables: number;
  max_menu_items: number;
  max_staff: number;
  features: unknown;
  trial_days: number;
  grace_period_days: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}): SubscriptionPlanView {
  const f = (row.features ?? {}) as Partial<SubscriptionPlanFeatures>;
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    monthlyPricePkr: Number(row.monthly_price_pkr),
    yearlyPricePkr: Number(row.yearly_price_pkr),
    maxBranches: row.max_branches,
    maxTables: row.max_tables,
    maxMenuItems: row.max_menu_items,
    maxStaff: row.max_staff,
    features: {
      kitchen_display: f.kitchen_display ?? true,
      cash_payments: f.cash_payments ?? true,
      analytics: f.analytics ?? false,
    },
    trialDays: row.trial_days,
    gracePeriodDays: row.grace_period_days,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function hydrateSubscriptions(
  rows: {
    id: string;
    restaurant_id: string;
    plan_id: string;
    billing_cycle: string;
    status: string;
    trial_ends_at: string | null;
    current_period_start: string;
    current_period_end: string;
    grace_period_ends_at: string | null;
    cancelled_at: string | null;
    cancel_reason: string | null;
    created_at: string;
    updated_at: string;
  }[],
): Promise<RestaurantSubscriptionView[]> {
  if (rows.length === 0) return [];
  const restIds = Array.from(new Set(rows.map((r) => r.restaurant_id)));
  const planIds = Array.from(new Set(rows.map((r) => r.plan_id)));

  const [restsRes, plansRes] = await Promise.all([
    supabaseAdmin.from("restaurants").select("id, name, slug, status").in("id", restIds),
    supabaseAdmin
      .from("subscription_plans")
      .select("id, code, name, monthly_price_pkr, yearly_price_pkr")
      .in("id", planIds),
  ]);

  const restById = new Map((restsRes.data ?? []).map((r) => [r.id, r]));
  const planById = new Map((plansRes.data ?? []).map((p) => [p.id, p]));

  return rows.map((row) => {
    const rest = restById.get(row.restaurant_id);
    const plan = planById.get(row.plan_id);
    const status = row.status as SubscriptionStatus;
    const evalResult = evaluateSubscriptionEntitlement({
      status,
      trialEndsAt: row.trial_ends_at,
      currentPeriodEnd: row.current_period_end,
      gracePeriodEndsAt: row.grace_period_ends_at,
    });

    return {
      id: row.id,
      restaurantId: row.restaurant_id,
      restaurantName: rest?.name ?? "Restaurant",
      restaurantSlug: rest?.slug ?? "",
      restaurantStatus: rest?.status ?? "active",
      planId: row.plan_id,
      planCode: plan?.code ?? "",
      planName: plan?.name ?? "Plan",
      monthlyPricePkr: Number(plan?.monthly_price_pkr ?? 0),
      yearlyPricePkr: Number(plan?.yearly_price_pkr ?? 0),
      billingCycle: row.billing_cycle as SubscriptionBillingCycle,
      status,
      effectiveStatus: evalResult.effectiveStatus,
      trialEndsAt: row.trial_ends_at,
      currentPeriodStart: row.current_period_start,
      currentPeriodEnd: row.current_period_end,
      gracePeriodEndsAt: row.grace_period_ends_at,
      cancelledAt: row.cancelled_at,
      cancelReason: row.cancel_reason,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });
}

async function hydratePayments(
  rows: {
    id: string;
    restaurant_id: string;
    subscription_id: string;
    plan_id: string;
    billing_cycle: string;
    submitted_amount_pkr: number;
    verified_amount_pkr: number | null;
    payment_method: string;
    payment_reference: string;
    proof_note: string | null;
    status: string;
    submitted_by: string | null;
    submitted_at: string;
    reviewed_by: string | null;
    reviewed_at: string | null;
    rejection_reason: string | null;
  }[],
): Promise<SubscriptionPaymentView[]> {
  if (rows.length === 0) return [];
  const restIds = Array.from(new Set(rows.map((r) => r.restaurant_id)));
  const planIds = Array.from(new Set(rows.map((r) => r.plan_id)));
  const userIds = Array.from(
    new Set(
      rows.flatMap((r) => [r.submitted_by, r.reviewed_by]).filter((id): id is string => Boolean(id)),
    ),
  );

  const [restsRes, plansRes, profilesRes] = await Promise.all([
    supabaseAdmin.from("restaurants").select("id, name").in("id", restIds),
    supabaseAdmin.from("subscription_plans").select("id, name").in("id", planIds),
    userIds.length > 0
      ? supabaseAdmin.from("user_profiles").select("id, full_name").in("id", userIds)
      : Promise.resolve({ data: [] }),
  ]);

  const restById = new Map((restsRes.data ?? []).map((r) => [r.id, r.name]));
  const planById = new Map((plansRes.data ?? []).map((p) => [p.id, p.name]));
  const userById = new Map((profilesRes.data ?? []).map((u) => [u.id, u.full_name]));

  return rows.map((r) => ({
    id: r.id,
    restaurantId: r.restaurant_id,
    restaurantName: restById.get(r.restaurant_id) ?? "Restaurant",
    subscriptionId: r.subscription_id,
    planId: r.plan_id,
    planName: planById.get(r.plan_id) ?? "Plan",
    billingCycle: r.billing_cycle as SubscriptionBillingCycle,
    submittedAmountPkr: Number(r.submitted_amount_pkr),
    verifiedAmountPkr: r.verified_amount_pkr !== null ? Number(r.verified_amount_pkr) : null,
    paymentMethod: r.payment_method as SubscriptionPaymentMethod,
    paymentReference: r.payment_reference,
    proofNote: r.proof_note,
    status: r.status as SubscriptionPaymentStatus,
    submittedBy: r.submitted_by,
    submittedByName: r.submitted_by ? (userById.get(r.submitted_by) ?? "Owner") : null,
    submittedAt: r.submitted_at,
    reviewedBy: r.reviewed_by,
    reviewedByName: r.reviewed_by ? (userById.get(r.reviewed_by) ?? "Super Admin") : null,
    reviewedAt: r.reviewed_at,
    rejectionReason: r.rejection_reason,
  }));
}

export const supabaseSubscriptionRepository: SubscriptionRepository = {
  async listPlans(includeInactive = true) {
    let query = supabaseAdmin
      .from("subscription_plans")
      .select("*")
      .order("monthly_price_pkr", { ascending: true });
    if (!includeInactive) {
      query = query.eq("is_active", true);
    }
    const { data, error } = await query;
    if (error || !data) return [];
    return data.map(mapPlanRow);
  },

  async findPlanById(planId) {
    const { data, error } = await supabaseAdmin
      .from("subscription_plans")
      .select("*")
      .eq("id", planId)
      .maybeSingle();
    if (error || !data) return null;
    return mapPlanRow(data);
  },

  async createPlan(input) {
    const { data, error } = await supabaseAdmin
      .from("subscription_plans")
      .insert({
        code: input.code,
        name: input.name,
        description: input.description,
        monthly_price_pkr: input.monthlyPricePkr,
        yearly_price_pkr: input.yearlyPricePkr,
        max_branches: input.maxBranches,
        max_tables: input.maxTables,
        max_menu_items: input.maxMenuItems,
        max_staff: input.maxStaff,
        trial_days: input.trialDays,
        grace_period_days: input.gracePeriodDays,
        features: input.features as unknown as Json,
      })
      .select("*")
      .single();

    if (error || !data) {
      if (error?.message.includes("duplicate")) {
        throw new ConflictError(`A subscription plan with code "${input.code}" already exists.`);
      }
      throw new Error(`Failed to create plan: ${error?.message ?? "Unknown error"}`);
    }
    return mapPlanRow(data);
  },

  async updatePlan(planId, patch) {
    const updateData: Database["public"]["Tables"]["subscription_plans"]["Update"] = {};
    if (patch.name !== undefined) updateData.name = patch.name;
    if (patch.description !== undefined) updateData.description = patch.description;
    if (patch.monthlyPricePkr !== undefined) updateData.monthly_price_pkr = patch.monthlyPricePkr;
    if (patch.yearlyPricePkr !== undefined) updateData.yearly_price_pkr = patch.yearlyPricePkr;
    if (patch.maxBranches !== undefined) updateData.max_branches = patch.maxBranches;
    if (patch.maxTables !== undefined) updateData.max_tables = patch.maxTables;
    if (patch.maxMenuItems !== undefined) updateData.max_menu_items = patch.maxMenuItems;
    if (patch.maxStaff !== undefined) updateData.max_staff = patch.maxStaff;
    if (patch.trialDays !== undefined) updateData.trial_days = patch.trialDays;
    if (patch.gracePeriodDays !== undefined) updateData.grace_period_days = patch.gracePeriodDays;
    if (patch.isActive !== undefined) updateData.is_active = patch.isActive;
    if (patch.features !== undefined) updateData.features = patch.features as unknown as Json;

    const { data, error } = await supabaseAdmin
      .from("subscription_plans")
      .update(updateData)
      .eq("id", planId)
      .select("*")
      .maybeSingle();

    if (error || !data) {
      throw new NotFoundError("Subscription plan not found.");
    }
    return mapPlanRow(data);
  },

  async listSubscriptions() {
    const { data, error } = await supabaseAdmin
      .from("restaurant_subscriptions")
      .select("*")
      .order("updated_at", { ascending: false });
    if (error || !data) return [];
    return hydrateSubscriptions(data);
  },

  async findSubscriptionByRestaurantId(restaurantId) {
    const { data, error } = await supabaseAdmin
      .from("restaurant_subscriptions")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .maybeSingle();
    if (error || !data) return null;
    const hydrated = await hydrateSubscriptions([data]);
    return hydrated[0] ?? null;
  },

  async getRestaurantUsageCounts(restaurantId) {
    const [branchesRes, tablesRes, itemsRes, staffRes] = await Promise.all([
      supabaseAdmin
        .from("branches")
        .select("id", { count: "exact", head: true })
        .eq("restaurant_id", restaurantId)
        .eq("status", "active"),
      supabaseAdmin
        .from("restaurant_tables")
        .select("id", { count: "exact", head: true })
        .eq("restaurant_id", restaurantId)
        .eq("status", "active"),
      supabaseAdmin
        .from("menu_items")
        .select("id", { count: "exact", head: true })
        .eq("restaurant_id", restaurantId)
        .is("archived_at", null),
      supabaseAdmin
        .from("restaurant_members")
        .select("id", { count: "exact", head: true })
        .eq("restaurant_id", restaurantId)
        .eq("status", "active"),
    ]);

    return {
      branches: branchesRes.count ?? 0,
      tables: tablesRes.count ?? 0,
      menuItems: itemsRes.count ?? 0,
      staff: staffRes.count ?? 0,
    };
  },

  async upsertSubscription(input) {
    const { data, error } = await supabaseAdmin
      .from("restaurant_subscriptions")
      .upsert(
        {
          restaurant_id: input.restaurantId,
          plan_id: input.planId,
          billing_cycle: input.billingCycle,
          status: input.status,
          trial_ends_at: input.trialEndsAt,
          current_period_start: input.currentPeriodStart,
          current_period_end: input.currentPeriodEnd,
          grace_period_ends_at: input.gracePeriodEndsAt,
          cancelled_at: input.cancelledAt,
          cancel_reason: input.cancelReason,
          assigned_by: input.assignedBy,
        },
        { onConflict: "restaurant_id" },
      )
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(`Failed to save subscription: ${error?.message ?? "Unknown error"}`);
    }
    const hydrated = await hydrateSubscriptions([data]);
    return hydrated[0]!;
  },

  async listSubscriptionPayments(restaurantId) {
    let query = supabaseAdmin
      .from("subscription_payments")
      .select("*")
      .order("submitted_at", { ascending: false })
      .limit(100);
    if (restaurantId) {
      query = query.eq("restaurant_id", restaurantId);
    }
    const { data, error } = await query;
    if (error || !data) return [];
    return hydratePayments(data);
  },

  async createSubscriptionPayment(input) {
    const { data: existing } = await supabaseAdmin
      .from("subscription_payments")
      .select("*")
      .eq("restaurant_id", input.restaurantId)
      .eq("idempotency_key", input.idempotencyKey)
      .maybeSingle();

    if (existing) {
      const hydrated = await hydratePayments([existing]);
      return { payment: hydrated[0]!, deduplicated: true };
    }

    const { data, error } = await supabaseAdmin
      .from("subscription_payments")
      .insert({
        restaurant_id: input.restaurantId,
        subscription_id: input.subscriptionId,
        plan_id: input.planId,
        billing_cycle: input.billingCycle,
        submitted_amount_pkr: input.submittedAmountPkr,
        payment_method: input.paymentMethod,
        payment_reference: input.paymentReference,
        proof_note: input.proofNote,
        submitted_by: input.submittedBy,
        idempotency_key: input.idempotencyKey,
        status: "pending_verification",
      })
      .select("*")
      .single();

    if (error || !data) {
      throw new Error(`Failed to submit subscription payment: ${error?.message ?? "Unknown error"}`);
    }
    const hydrated = await hydratePayments([data]);
    return { payment: hydrated[0]!, deduplicated: false };
  },

  async reviewSubscriptionPaymentAtomic(input) {
    const { data, error } = await supabaseAdmin.rpc("review_subscription_payment", {
      p_payment_id: input.paymentId,
      p_admin_id: input.adminId,
      p_decision: input.decision,
      p_verified_amount: input.verifiedAmountPkr ?? null,
      p_rejection_reason: input.rejectionReason ?? null,
    });

    if (error) {
      if (error.message.includes("SUBSCRIPTION_PAYMENT_NOT_FOUND")) {
        throw new NotFoundError("Subscription payment submission was not found.");
      }
      if (error.message.includes("SUBSCRIPTION_PAYMENT_ALREADY_REVIEWED")) {
        throw new ConflictError("This subscription payment has already been reviewed.");
      }
      if (error.message.includes("INVALID_VERIFIED_AMOUNT")) {
        throw new ValidationError("Verified amount must be greater than zero.");
      }
      if (error.message.includes("REJECTION_REASON_REQUIRED")) {
        throw new ValidationError("Rejection reason is required.");
      }
      throw new Error(`Failed to review subscription payment: ${error.message}`);
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row) throw new Error("Review RPC returned no result.");

    return {
      paymentId: row.payment_id,
      newStatus: row.new_status,
      subscriptionId: row.subscription_id,
    };
  },

  async recordAuditLog(input) {
    await supabaseAdmin.from("audit_logs").insert({
      restaurant_id: input.restaurantId,
      actor_id: input.actorId,
      action: input.action,
      entity_type: input.entityType,
      entity_id: input.entityId,
      metadata: (input.metadata ?? {}) as NonNullable<Json>,
    });
  },
};
