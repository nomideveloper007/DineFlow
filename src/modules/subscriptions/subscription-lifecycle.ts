import type { SubscriptionStatus } from "@/types/domain";
import type {
  RestaurantUsageCounts,
  SubscriptionEntitlementEvaluation,
  SubscriptionPlanView,
} from "./subscription.types";

const VALID_SUBSCRIPTION_TRANSITIONS: Record<SubscriptionStatus, readonly SubscriptionStatus[]> = {
  trialing: ["active", "past_due", "suspended", "cancelled", "expired"],
  active: ["past_due", "suspended", "cancelled", "expired"],
  past_due: ["active", "suspended", "cancelled", "expired"],
  suspended: ["active", "cancelled", "expired"],
  cancelled: ["active"],
  expired: ["active", "trialing"],
};

export function canTransitionSubscriptionStatus(
  from: SubscriptionStatus,
  to: SubscriptionStatus,
): boolean {
  if (from === to) return true;
  return VALID_SUBSCRIPTION_TRANSITIONS[from].includes(to);
}

/**
 * Evaluates effective subscription status and operational entitlements at `now`.
 * Historical reads (orders, receipts, analytics) are ALWAYS preserved regardless of status.
 */
export function evaluateSubscriptionEntitlement(
  subscription: {
    status: SubscriptionStatus;
    trialEndsAt: string | null;
    currentPeriodEnd: string;
    gracePeriodEndsAt: string | null;
  } | null,
  now = new Date(),
): SubscriptionEntitlementEvaluation {
  if (!subscription) {
    return {
      effectiveStatus: "expired",
      canOperateWrites: false,
      canReadHistoricalData: true,
      inGracePeriod: false,
      statusMessage: "No active DineFlow subscription is assigned to this restaurant.",
      renewalInstructions:
        "Choose a plan below and submit your manual bank transfer or cash deposit reference for Super Admin verification.",
    };
  }

  const nowMs = now.getTime();
  let effectiveStatus: SubscriptionStatus = subscription.status;

  if (
    subscription.status === "trialing" &&
    subscription.trialEndsAt &&
    new Date(subscription.trialEndsAt).getTime() <= nowMs
  ) {
    effectiveStatus = "expired";
  } else if (
    subscription.status === "active" &&
    new Date(subscription.currentPeriodEnd).getTime() <= nowMs
  ) {
    if (
      subscription.gracePeriodEndsAt &&
      new Date(subscription.gracePeriodEndsAt).getTime() > nowMs
    ) {
      effectiveStatus = "past_due";
    } else {
      effectiveStatus = "expired";
    }
  } else if (
    subscription.status === "past_due" &&
    subscription.gracePeriodEndsAt &&
    new Date(subscription.gracePeriodEndsAt).getTime() <= nowMs
  ) {
    effectiveStatus = "expired";
  }

  switch (effectiveStatus) {
    case "active":
      return {
        effectiveStatus,
        canOperateWrites: true,
        canReadHistoricalData: true,
        inGracePeriod: false,
        statusMessage: "Subscription is active. All plan features are enabled.",
        renewalInstructions: "Submit a renewal payment before your current period ends.",
      };
    case "trialing":
      return {
        effectiveStatus,
        canOperateWrites: true,
        canReadHistoricalData: true,
        inGracePeriod: false,
        statusMessage: "Trial period active. Full trial entitlements are enabled.",
        renewalInstructions:
          "Submit a manual subscription payment before the trial ends to avoid interruption.",
      };
    case "past_due":
      return {
        effectiveStatus,
        canOperateWrites: true,
        canReadHistoricalData: true,
        inGracePeriod: true,
        statusMessage:
          "Subscription payment is past due (grace period active). Operations remain available temporarily.",
        renewalInstructions:
          "Please submit your manual renewal payment proof immediately to prevent suspension.",
      };
    case "suspended":
      return {
        effectiveStatus,
        canOperateWrites: false,
        canReadHistoricalData: true,
        inGracePeriod: false,
        statusMessage:
          "Subscription is suspended. Write operations are restricted, while historical orders, receipts, and reports remain readable.",
        renewalInstructions:
          "Contact DineFlow Platform Support or submit a renewal payment reference for verification.",
      };
    case "cancelled":
      return {
        effectiveStatus,
        canOperateWrites: false,
        canReadHistoricalData: true,
        inGracePeriod: false,
        statusMessage:
          "Subscription has been cancelled. Historical orders, receipts, and reports remain preserved.",
        renewalInstructions: "Select a plan and submit a manual payment to reactivate your workspace.",
      };
    case "expired":
      return {
        effectiveStatus,
        canOperateWrites: false,
        canReadHistoricalData: true,
        inGracePeriod: false,
        statusMessage:
          "Subscription has expired. Paid features are restricted, while historical data remains safe.",
        renewalInstructions:
          "Select a plan and submit your manual bank transfer or cash deposit proof for Super Admin approval.",
      };
  }
}

export function checkPlanUsageDowngrade(
  usage: RestaurantUsageCounts,
  targetPlan: Pick<
    SubscriptionPlanView,
    "name" | "maxBranches" | "maxTables" | "maxMenuItems" | "maxStaff"
  >,
): { allowed: boolean; violations: string[] } {
  const violations: string[] = [];
  if (usage.branches > targetPlan.maxBranches) {
    violations.push(
      `Branches (${usage.branches}) exceed ${targetPlan.name} limit (${targetPlan.maxBranches}).`,
    );
  }
  if (usage.tables > targetPlan.maxTables) {
    violations.push(
      `Tables (${usage.tables}) exceed ${targetPlan.name} limit (${targetPlan.maxTables}).`,
    );
  }
  if (usage.menuItems > targetPlan.maxMenuItems) {
    violations.push(
      `Menu items (${usage.menuItems}) exceed ${targetPlan.name} limit (${targetPlan.maxMenuItems}).`,
    );
  }
  if (usage.staff > targetPlan.maxStaff) {
    violations.push(
      `Active staff (${usage.staff}) exceed ${targetPlan.name} limit (${targetPlan.maxStaff}).`,
    );
  }

  return {
    allowed: violations.length === 0,
    violations,
  };
}
