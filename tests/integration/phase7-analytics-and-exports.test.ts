import { beforeEach, describe, expect, it } from "vitest";
import { AuthorizationError } from "@/lib/errors/app-error";
import { resetRateLimits } from "@/lib/security/rate-limit.server";
import { computeAnalyticsComparison } from "@/modules/analytics/analytics-dates";
import type { AnalyticsRepository } from "@/modules/analytics/analytics.repository.server";
import {
  exportRestaurantAnalyticsCsv,
  getRestaurantAnalytics,
} from "@/modules/analytics/analytics.service.server";
import type {
  AnalyticsDashboardPayload,
  AnalyticsDateRangeResolved,
  AnalyticsGranularity,
} from "@/modules/analytics/analytics.types";
import { acceptInvitation } from "@/modules/invitations/invitation.service.server";
import { createRestaurant } from "@/modules/restaurants/restaurant.service.server";
import { InMemoryPhase3Harness } from "../helpers/in-memory-phase3";

class InMemoryPhase7AnalyticsRepo implements AnalyticsRepository {
  records: {
    restaurantId: string;
    branchId: string;
    placedAt: string;
    status: "served" | "cancelled";
    paymentStatus: "paid" | "pending" | "partially_refunded";
    totalAmount: number;
    paidAmount: number;
    refundedAmount: number;
    items: { menuItemId: string; itemName: string; quantity: number; lineTotal: number }[];
  }[] = [];

  async resolveTimezone() {
    return "Asia/Karachi";
  }

  async getDashboardAnalytics(input: {
    restaurantId: string;
    branchId: string | null;
    range: AnalyticsDateRangeResolved;
    granularity: AnalyticsGranularity;
  }): Promise<AnalyticsDashboardPayload> {
    const startMs = new Date(input.range.startAtIso).getTime();
    const endMs = new Date(input.range.endAtIso).getTime();

    const scoped = this.records.filter((r) => {
      if (r.restaurantId !== input.restaurantId) return false;
      if (input.branchId && r.branchId !== input.branchId) return false;
      const t = new Date(r.placedAt).getTime();
      return t >= startMs && t < endMs;
    });

    const nonCancelled = scoped.filter((r) => r.status !== "cancelled");
    const cancelled = scoped.filter((r) => r.status === "cancelled");
    const totalSales = nonCancelled.reduce((s, r) => s + r.totalAmount, 0);
    const paidPaymentsAmount = scoped.reduce((s, r) => s + r.paidAmount, 0);
    const pendingOrders = nonCancelled.filter((r) => r.paymentStatus === "pending");
    const refundedAmount = scoped.reduce((s, r) => s + r.refundedAmount, 0);

    const itemMap = new Map<string, { menuItemId: string; itemName: string; quantitySold: number; revenue: number }>();
    for (const ord of nonCancelled) {
      for (const it of ord.items) {
        const cur = itemMap.get(it.itemName) ?? {
          menuItemId: it.menuItemId,
          itemName: it.itemName,
          quantitySold: 0,
          revenue: 0,
        };
        cur.quantitySold += it.quantity;
        cur.revenue += it.lineTotal;
        itemMap.set(it.itemName, cur);
      }
    }

    const current = {
      totalSales,
      totalOrders: scoped.length,
      nonCancelledOrders: nonCancelled.length,
      averageOrderValue: nonCancelled.length > 0 ? Number((totalSales / nonCancelled.length).toFixed(2)) : 0,
      paidPaymentsAmount,
      paidPaymentsCount: scoped.filter((r) => r.paidAmount > 0).length,
      pendingPaymentsAmount: pendingOrders.reduce((s, r) => s + r.totalAmount, 0),
      pendingPaymentsCount: pendingOrders.length,
      refundedAmount,
      cancelledOrders: cancelled.length,
    };

    const previous = {
      totalSales: 0,
      totalOrders: 0,
      nonCancelledOrders: 0,
      averageOrderValue: 0,
      paidPaymentsAmount: 0,
      refundedAmount: 0,
      cancelledOrders: 0,
    };

    return {
      range: input.range,
      granularity: input.granularity,
      current,
      previous,
      comparison: computeAnalyticsComparison(current, previous),
      timeSeries:
        scoped.length > 0
          ? [{ bucket: input.range.startDateLocal, sales: totalSales, orders: scoped.length, collections: paidPaymentsAmount }]
          : [],
      topItems: Array.from(itemMap.values()).sort((a, b) => b.quantitySold - a.quantitySold),
      leastItems: Array.from(itemMap.values()).sort((a, b) => a.quantitySold - b.quantitySold),
      categorySales: [],
      peakHours: [],
      ordersByStatus: [],
      paymentMethods: [],
      cashByStaff: [],
      cancellations: cancelled.map((c) => ({
        orderNumber: "DF-CANC",
        branchName: "Branch",
        tableNumber: "T1",
        totalAmount: c.totalAmount,
        placedAt: c.placedAt,
        reason: "Cancelled",
      })),
      refunds: [],
    };
  }
}

describe("DineFlow Phase 7 — Analytics Aggregation, Branch Scoping, Exports & Tenant Isolation", () => {
  let p3: InMemoryPhase3Harness;
  let analyticsRepo: InMemoryPhase7AnalyticsRepo;
  let ownerA: ReturnType<InMemoryPhase3Harness["base"]["registerUser"]>;
  let staffA: ReturnType<InMemoryPhase3Harness["base"]["registerUser"]>;
  let ownerB: ReturnType<InMemoryPhase3Harness["base"]["registerUser"]>;
  let tenantA: { restaurantId: string; branchId: string };
  let tenantB: { restaurantId: string; branchId: string };

  beforeEach(async () => {
    resetRateLimits();
    p3 = new InMemoryPhase3Harness();
    analyticsRepo = new InMemoryPhase7AnalyticsRepo();

    const superAdmin = p3.base.registerUser({
      email: "superadmin@dineflow.io",
      fullName: "Platform Admin",
      isPlatformAdmin: true,
    });
    ownerA = p3.base.registerUser({ email: "owner-a@spice.com", fullName: "Owner A" });
    staffA = p3.base.registerUser({ email: "staff-a@spice.com", fullName: "Server A" });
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
    const tokenA = new URL(resA.emailDelivery.inviteUrl).searchParams.get("token")!;
    await acceptInvitation(
      ownerA.request(),
      { token: tokenA },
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
    const tokenB = new URL(resB.emailDelivery.inviteUrl).searchParams.get("token")!;
    await acceptInvitation(
      ownerB.request(),
      { token: tokenB },
      { authRepo: p3.base.authRepo, invitationRepo: p3.base.invitationRepo },
    );

    tenantA = { restaurantId: resA.restaurantId, branchId: resA.branchId };
    tenantB = { restaurantId: resB.restaurantId, branchId: resB.branchId };

    p3.base.memberships.push({
      id: "mem-staff-a",
      restaurantId: tenantA.restaurantId,
      userId: staffA.user.id,
      role: "staff",
      status: "active",
      createdAt: new Date().toISOString(),
    });

    const todayIso = new Date().toISOString();
    analyticsRepo.records.push(
      {
        restaurantId: tenantA.restaurantId,
        branchId: tenantA.branchId,
        placedAt: todayIso,
        status: "served",
        paymentStatus: "partially_refunded",
        totalAmount: 1000,
        paidAmount: 1000,
        refundedAmount: 200,
        items: [{ menuItemId: "i1", itemName: "Cheez Burger", quantity: 2, lineTotal: 1000 }],
      },
      {
        restaurantId: tenantA.restaurantId,
        branchId: tenantA.branchId,
        placedAt: todayIso,
        status: "served",
        paymentStatus: "pending",
        totalAmount: 500,
        paidAmount: 0,
        refundedAmount: 0,
        items: [{ menuItemId: "i2", itemName: "Fries", quantity: 2, lineTotal: 500 }],
      },
      {
        restaurantId: tenantA.restaurantId,
        branchId: tenantA.branchId,
        placedAt: todayIso,
        status: "cancelled",
        paymentStatus: "pending",
        totalAmount: 800,
        paidAmount: 0,
        refundedAmount: 0,
        items: [{ menuItemId: "i1", itemName: "Cheez Burger", quantity: 1, lineTotal: 800 }],
      },
    );
  });

  it("separates sales, paid collections, pending payments, refunds, and cancelled orders accurately", async () => {
    const deps = { authRepo: p3.base.authRepo, analyticsRepo };
    const report = await getRestaurantAnalytics(
      ownerA.request(),
      { restaurantId: tenantA.restaurantId, preset: "today" },
      deps,
    );

    expect(report.current.totalSales).toBe(1500);
    expect(report.current.totalOrders).toBe(3);
    expect(report.current.nonCancelledOrders).toBe(2);
    expect(report.current.averageOrderValue).toBe(750);
    expect(report.current.paidPaymentsAmount).toBe(1000);
    expect(report.current.pendingPaymentsAmount).toBe(500);
    expect(report.current.refundedAmount).toBe(200);
    expect(report.current.cancelledOrders).toBe(1);
    expect(report.topItems[0]?.itemName).toBe("Cheez Burger");
    expect(report.topItems[0]?.quantitySold).toBe(2);

    const csv = await exportRestaurantAnalyticsCsv(
      ownerA.request(),
      { restaurantId: tenantA.restaurantId, preset: "today", reportType: "items" },
      deps,
    );
    expect(csv.filename).toContain("dineflow-top-items-");
    expect(csv.csv).toContain("Cheez Burger");
  });

  it("enforces role permissions, branch scoping, and cross-tenant isolation", async () => {
    const deps = { authRepo: p3.base.authRepo, analyticsRepo };

    // Staff cannot view financial analytics or export CSV
    await expect(
      getRestaurantAnalytics(staffA.request(), { restaurantId: tenantA.restaurantId }, deps),
    ).rejects.toThrow(AuthorizationError);

    await expect(
      exportRestaurantAnalyticsCsv(
        staffA.request(),
        { restaurantId: tenantA.restaurantId, reportType: "summary" },
        deps,
      ),
    ).rejects.toThrow(AuthorizationError);

    // Owner B cannot access Restaurant A analytics
    await expect(
      getRestaurantAnalytics(ownerB.request(), { restaurantId: tenantA.restaurantId }, deps),
    ).rejects.toThrow(AuthorizationError);

    // Owner A cannot filter by Restaurant B's branchId
    await expect(
      getRestaurantAnalytics(
        ownerA.request(),
        { restaurantId: tenantA.restaurantId, branchId: tenantB.branchId },
        deps,
      ),
    ).rejects.toThrow(AuthorizationError);

    // Empty dataset for Owner B returns zeroed metrics
    const emptyB = await getRestaurantAnalytics(
      ownerB.request(),
      { restaurantId: tenantB.restaurantId, preset: "last_7_days" },
      deps,
    );
    expect(emptyB.current.totalSales).toBe(0);
    expect(emptyB.current.totalOrders).toBe(0);
  });
});
