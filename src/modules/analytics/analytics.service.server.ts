import {
  requireBranchAccess,
  requireCurrentUser,
  requireRestaurantRole,
  supabaseAuthorizationRepository,
  type AuthorizationRepository,
} from "@/lib/authorization/authorization.server";
import { AuthorizationError } from "@/lib/errors/app-error";
import { parseWithSchema } from "@/lib/validation/parse";
import type { RestaurantRole } from "@/types/domain";
import { buildCsvDocument, resolveAnalyticsDateRange } from "./analytics-dates";
import {
  supabaseAnalyticsRepository,
  type AnalyticsRepository,
} from "./analytics.repository.server";
import { exportAnalyticsCsvSchema, getAnalyticsSchema } from "./analytics.schema";
import type { AnalyticsDashboardPayload } from "./analytics.types";

export interface AnalyticsServiceDeps {
  authRepo?: AuthorizationRepository | undefined;
  analyticsRepo?: AnalyticsRepository | undefined;
  now?: (() => Date) | undefined;
}

const ANALYTICS_ALLOWED_ROLES: readonly RestaurantRole[] = ["owner", "manager"];

export async function getRestaurantAnalytics(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: AnalyticsServiceDeps = {},
): Promise<AnalyticsDashboardPayload> {
  const authRepo = deps.authRepo ?? supabaseAuthorizationRepository;
  const analyticsRepo = deps.analyticsRepo ?? supabaseAnalyticsRepository;
  const now = deps.now ? deps.now() : new Date();

  const { user } = await requireCurrentUser(request, authRepo);
  const input = parseWithSchema(getAnalyticsSchema, rawInput);

  await requireRestaurantRole(
    {
      userId: user.id,
      restaurantId: input.restaurantId,
      allowedRoles: ANALYTICS_ALLOWED_ROLES,
      allowSuspendedRead: true,
    },
    authRepo,
  );

  if (input.branchId) {
    const branch = await requireBranchAccess(
      user.id,
      input.branchId,
      ANALYTICS_ALLOWED_ROLES,
      authRepo,
    );
    if (branch.restaurantId !== input.restaurantId) {
      throw new AuthorizationError("Branch does not belong to the requested restaurant.");
    }
  }

  const timezone = await analyticsRepo.resolveTimezone(input.restaurantId, input.branchId);
  const range = resolveAnalyticsDateRange({
    preset: input.preset,
    timezone,
    customStartDate: input.customStartDate,
    customEndDate: input.customEndDate,
    now,
  });

  return analyticsRepo.getDashboardAnalytics({
    restaurantId: input.restaurantId,
    branchId: input.branchId,
    range,
    granularity: input.granularity,
  });
}

export async function exportRestaurantAnalyticsCsv(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: AnalyticsServiceDeps = {},
): Promise<{ filename: string; csv: string }> {
  const input = parseWithSchema(exportAnalyticsCsvSchema, rawInput);
  const payload = await getRestaurantAnalytics(request, input, deps);
  const rangeSuffix = `${payload.range.startDateLocal}_to_${payload.range.endDateLocal}`;

  switch (input.reportType) {
    case "items": {
      const csv = buildCsvDocument(
        ["Ranking", "Item Name", "Quantity Sold", "Revenue (PKR)"],
        payload.topItems.map((item, idx) => [
          idx + 1,
          item.itemName,
          item.quantitySold,
          item.revenue.toFixed(2),
        ]),
      );
      return { filename: `dineflow-top-items-${rangeSuffix}.csv`, csv };
    }

    case "cancellations_refunds": {
      const rows: (string | number | null | undefined)[][] = [
        ...payload.cancellations.map((c) => [
          "Cancellation",
          c.orderNumber,
          c.branchName,
          c.tableNumber,
          c.totalAmount.toFixed(2),
          c.reason ?? "",
          c.placedAt,
        ]),
        ...payload.refunds.map((r) => [
          "Manual Cash Refund",
          r.orderNumber,
          r.receiptNumber,
          r.performedByName,
          r.amount.toFixed(2),
          r.reason ?? "",
          r.createdAt,
        ]),
      ];
      const csv = buildCsvDocument(
        ["Type", "Order #", "Branch / Receipt", "Table / Staff", "Amount (PKR)", "Reason", "Timestamp"],
        rows,
      );
      return { filename: `dineflow-cancellations-refunds-${rangeSuffix}.csv`, csv };
    }

    case "staff_cash": {
      const csv = buildCsvDocument(
        ["Staff Member", "Collections Count", "Cash Collected (PKR)", "Cash Refunded (PKR)"],
        payload.cashByStaff.map((s) => [
          s.staffName,
          s.collectionCount,
          s.collectedAmount.toFixed(2),
          s.refundedAmount.toFixed(2),
        ]),
      );
      return { filename: `dineflow-staff-cash-${rangeSuffix}.csv`, csv };
    }

    case "summary":
    default: {
      const csv = buildCsvDocument(
        ["Period Bucket", "Sales (PKR)", "Orders", "Cash Collected (PKR)"],
        payload.timeSeries.map((pt) => [
          pt.bucket,
          pt.sales.toFixed(2),
          pt.orders,
          pt.collections.toFixed(2),
        ]),
      );
      return { filename: `dineflow-sales-summary-${rangeSuffix}.csv`, csv };
    }
  }
}
