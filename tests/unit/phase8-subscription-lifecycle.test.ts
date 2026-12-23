import { describe, expect, it } from "vitest";
import {
  canTransitionSubscriptionStatus,
  checkPlanUsageDowngrade,
  evaluateSubscriptionEntitlement,
} from "@/modules/subscriptions/subscription-lifecycle";

describe("DineFlow Phase 8 — Subscription Lifecycle, Entitlements & Downgrade Guards", () => {
  it("validates subscription status lifecycle transitions", () => {
    expect(canTransitionSubscriptionStatus("trialing", "active")).toBe(true);
    expect(canTransitionSubscriptionStatus("active", "past_due")).toBe(true);
    expect(canTransitionSubscriptionStatus("past_due", "suspended")).toBe(true);
    expect(canTransitionSubscriptionStatus("suspended", "active")).toBe(true);
    expect(canTransitionSubscriptionStatus("cancelled", "expired")).toBe(false);
    expect(canTransitionSubscriptionStatus("cancelled", "active")).toBe(true);
  });

  it("evaluates trial expiry, grace period, and preserves historical read access", () => {
    const now = new Date("2026-12-23T12:00:00.000Z");

    // Expired trial
    const expiredTrial = evaluateSubscriptionEntitlement(
      {
        status: "trialing",
        trialEndsAt: "2026-12-22T12:00:00.000Z",
        currentPeriodEnd: "2026-12-22T12:00:00.000Z",
        gracePeriodEndsAt: null,
      },
      now,
    );
    expect(expiredTrial.effectiveStatus).toBe("expired");
    expect(expiredTrial.canOperateWrites).toBe(false);
    expect(expiredTrial.canReadHistoricalData).toBe(true);

    // Active within grace period -> past_due (writes still allowed temporarily)
    const inGrace = evaluateSubscriptionEntitlement(
      {
        status: "active",
        trialEndsAt: null,
        currentPeriodEnd: "2026-12-20T12:00:00.000Z",
        gracePeriodEndsAt: "2026-12-27T12:00:00.000Z",
      },
      now,
    );
    expect(inGrace.effectiveStatus).toBe("past_due");
    expect(inGrace.inGracePeriod).toBe(true);
    expect(inGrace.canOperateWrites).toBe(true);
    expect(inGrace.canReadHistoricalData).toBe(true);

    // Suspended -> writes blocked, historical data preserved
    const suspended = evaluateSubscriptionEntitlement(
      {
        status: "suspended",
        trialEndsAt: null,
        currentPeriodEnd: "2026-12-30T12:00:00.000Z",
        gracePeriodEndsAt: null,
      },
      now,
    );
    expect(suspended.effectiveStatus).toBe("suspended");
    expect(suspended.canOperateWrites).toBe(false);
    expect(suspended.canReadHistoricalData).toBe(true);
  });

  it("blocks plan downgrade when existing usage exceeds target plan limits", () => {
    const check = checkPlanUsageDowngrade(
      { branches: 3, tables: 25, menuItems: 80, staff: 12 },
      {
        name: "Launch",
        maxBranches: 1,
        maxTables: 15,
        maxMenuItems: 60,
        maxStaff: 8,
      },
    );
    expect(check.allowed).toBe(false);
    expect(check.violations).toHaveLength(4);
  });
});
