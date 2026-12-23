import type { OrderPaymentMethod, OrderStatus } from "@/types/domain";

export type AnalyticsDatePreset =
  | "today"
  | "yesterday"
  | "last_7_days"
  | "last_30_days"
  | "this_month"
  | "previous_month"
  | "custom";

export type AnalyticsGranularity = "day" | "week" | "month";

export type AnalyticsCsvReportType = "summary" | "items" | "cancellations_refunds" | "staff_cash";

export interface AnalyticsDateRangeResolved {
  preset: AnalyticsDatePreset;
  timezone: string;
  startDateLocal: string;
  endDateLocal: string;
  startAtIso: string;
  endAtIso: string;
  prevStartAtIso: string;
  prevEndAtIso: string;
}

export interface AnalyticsKpiMetrics {
  totalSales: number;
  totalOrders: number;
  nonCancelledOrders: number;
  averageOrderValue: number;
  paidPaymentsAmount: number;
  paidPaymentsCount: number;
  pendingPaymentsAmount: number;
  pendingPaymentsCount: number;
  refundedAmount: number;
  cancelledOrders: number;
}

export interface AnalyticsKpiComparison {
  totalSalesDeltaPct: number | null;
  totalOrdersDeltaPct: number | null;
  averageOrderValueDeltaPct: number | null;
  paidPaymentsDeltaPct: number | null;
  refundedAmountDeltaPct: number | null;
  cancelledOrdersDeltaPct: number | null;
}

export interface AnalyticsTimeSeriesPoint {
  bucket: string;
  sales: number;
  orders: number;
  collections: number;
}

export interface AnalyticsProductMetric {
  menuItemId: string;
  itemName: string;
  quantitySold: number;
  revenue: number;
}

export interface AnalyticsCategoryMetric {
  categoryId: string;
  categoryName: string;
  quantitySold: number;
  revenue: number;
}

export interface AnalyticsPeakHourPoint {
  hour: number;
  label: string;
  orders: number;
  sales: number;
}

export interface AnalyticsStatusBreakdown {
  status: OrderStatus;
  count: number;
  amount: number;
}

export interface AnalyticsPaymentMethodBreakdown {
  paymentMethod: OrderPaymentMethod;
  count: number;
  amount: number;
}

export interface AnalyticsStaffCashMetric {
  staffId: string | null;
  staffName: string;
  collectionCount: number;
  collectedAmount: number;
  refundedAmount: number;
}

export interface AnalyticsCancellationRow {
  orderNumber: string;
  branchName: string;
  tableNumber: string;
  totalAmount: number;
  placedAt: string;
  reason: string | null;
}

export interface AnalyticsRefundRow {
  receiptNumber: string;
  orderNumber: string;
  amount: number;
  reason: string | null;
  performedByName: string;
  createdAt: string;
}

export interface AnalyticsDashboardPayload {
  range: AnalyticsDateRangeResolved;
  granularity: AnalyticsGranularity;
  current: AnalyticsKpiMetrics;
  previous: Pick<
    AnalyticsKpiMetrics,
    | "totalSales"
    | "totalOrders"
    | "nonCancelledOrders"
    | "averageOrderValue"
    | "paidPaymentsAmount"
    | "refundedAmount"
    | "cancelledOrders"
  >;
  comparison: AnalyticsKpiComparison;
  timeSeries: AnalyticsTimeSeriesPoint[];
  topItems: AnalyticsProductMetric[];
  leastItems: AnalyticsProductMetric[];
  categorySales: AnalyticsCategoryMetric[];
  peakHours: AnalyticsPeakHourPoint[];
  ordersByStatus: AnalyticsStatusBreakdown[];
  paymentMethods: AnalyticsPaymentMethodBreakdown[];
  cashByStaff: AnalyticsStaffCashMetric[];
  cancellations: AnalyticsCancellationRow[];
  refunds: AnalyticsRefundRow[];
}
