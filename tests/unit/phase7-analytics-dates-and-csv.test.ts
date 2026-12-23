import { describe, expect, it } from "vitest";
import {
  buildCsvDocument,
  computeAnalyticsComparison,
  escapeCsvCell,
  resolveAnalyticsDateRange,
} from "@/modules/analytics/analytics-dates";

describe("DineFlow Phase 7 — Timezone Date Ranges, Comparisons & CSV Security", () => {
  it("resolves today and yesterday boundaries accurately in Asia/Karachi (UTC+5)", () => {
    // 2026-12-23T20:30:00Z is 2026-12-24 01:30:00 in Asia/Karachi
    const now = new Date("2026-12-23T20:30:00.000Z");
    const todayRange = resolveAnalyticsDateRange({
      preset: "today",
      timezone: "Asia/Karachi",
      now,
    });

    expect(todayRange.startDateLocal).toBe("2026-12-24");
    expect(todayRange.endDateLocal).toBe("2026-12-24");
    // 2026-12-24 00:00 PKT = 2026-12-23T19:00:00.000Z
    expect(todayRange.startAtIso).toBe("2026-12-23T19:00:00.000Z");
    expect(todayRange.endAtIso).toBe("2026-12-24T19:00:00.000Z");

    const yesterdayRange = resolveAnalyticsDateRange({
      preset: "yesterday",
      timezone: "Asia/Karachi",
      now,
    });
    expect(yesterdayRange.startDateLocal).toBe("2026-12-23");
    expect(yesterdayRange.endDateLocal).toBe("2026-12-23");
  });

  it("resolves this_month, previous_month, and custom ranges with matching previous window", () => {
    const now = new Date("2026-03-15T12:00:00.000Z");

    const thisMonth = resolveAnalyticsDateRange({
      preset: "this_month",
      timezone: "UTC",
      now,
    });
    expect(thisMonth.startDateLocal).toBe("2026-03-01");
    expect(thisMonth.endDateLocal).toBe("2026-03-15");

    const prevMonth = resolveAnalyticsDateRange({
      preset: "previous_month",
      timezone: "UTC",
      now,
    });
    expect(prevMonth.startDateLocal).toBe("2026-02-01");
    expect(prevMonth.endDateLocal).toBe("2026-02-28");

    const custom = resolveAnalyticsDateRange({
      preset: "custom",
      timezone: "UTC",
      customStartDate: "2026-03-01",
      customEndDate: "2026-03-05",
      now,
    });
    const curSpan = new Date(custom.endAtIso).getTime() - new Date(custom.startAtIso).getTime();
    const prevSpan =
      new Date(custom.prevEndAtIso).getTime() - new Date(custom.prevStartAtIso).getTime();
    expect(curSpan).toBe(5 * 86_400_000);
    expect(prevSpan).toBe(curSpan);
  });

  it("computes period-over-period percentage comparisons safely", () => {
    const comparison = computeAnalyticsComparison(
      {
        totalSales: 1500,
        totalOrders: 12,
        nonCancelledOrders: 10,
        averageOrderValue: 150,
        paidPaymentsAmount: 1200,
        paidPaymentsCount: 8,
        pendingPaymentsAmount: 300,
        pendingPaymentsCount: 2,
        refundedAmount: 100,
        cancelledOrders: 2,
      },
      {
        totalSales: 1000,
        totalOrders: 10,
        averageOrderValue: 100,
        paidPaymentsAmount: 1000,
        refundedAmount: 0,
        cancelledOrders: 4,
      },
    );

    expect(comparison.totalSalesDeltaPct).toBe(50);
    expect(comparison.totalOrdersDeltaPct).toBe(20);
    expect(comparison.refundedAmountDeltaPct).toBeNull();
    expect(comparison.cancelledOrdersDeltaPct).toBe(-50);
  });

  it("neutralizes spreadsheet formula injection in CSV exports", () => {
    expect(escapeCsvCell("=SUM(A1:A10)")).toBe("\"'=SUM(A1:A10)\"");
    expect(escapeCsvCell("+1234")).toBe("\"'+1234\"");
    expect(escapeCsvCell("@evil")).toBe("\"'@evil\"");
    expect(escapeCsvCell('Burger "Special"')).toBe('"Burger ""Special"""');

    const csv = buildCsvDocument(["Item", "Qty"], [["Cheez Burger", 5]]);
    expect(csv).toBe('"Item","Qty"\r\n"Cheez Burger","5"');
  });
});
