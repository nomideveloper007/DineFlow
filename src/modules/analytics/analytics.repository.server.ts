import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { OrderPaymentMethod, OrderStatus } from "@/types/domain";
import { computeAnalyticsComparison } from "./analytics-dates";
import type {
  AnalyticsDashboardPayload,
  AnalyticsDateRangeResolved,
  AnalyticsGranularity,
  AnalyticsKpiMetrics,
} from "./analytics.types";

export interface AnalyticsRepository {
  resolveTimezone(restaurantId: string, branchId: string | null): Promise<string>;
  getDashboardAnalytics(input: {
    restaurantId: string;
    branchId: string | null;
    range: AnalyticsDateRangeResolved;
    granularity: AnalyticsGranularity;
  }): Promise<AnalyticsDashboardPayload>;
}

interface RawAnalyticsRpcResult {
  current?: {
    total_sales?: number;
    total_orders?: number;
    non_cancelled_orders?: number;
    paid_payments_amount?: number;
    paid_payments_count?: number;
    pending_payments_amount?: number;
    pending_payments_count?: number;
    refunded_amount?: number;
    cancelled_orders?: number;
  };
  previous?: {
    total_sales?: number;
    total_orders?: number;
    non_cancelled_orders?: number;
    paid_payments_amount?: number;
    refunded_amount?: number;
    cancelled_orders?: number;
  };
  time_series?: { bucket: string; sales: number; orders: number; collections: number }[];
  top_items?: { menu_item_id: string; item_name: string; quantity_sold: number; revenue: number }[];
  least_items?: { menu_item_id: string; item_name: string; quantity_sold: number; revenue: number }[];
  category_sales?: {
    category_id: string;
    category_name: string;
    quantity_sold: number;
    revenue: number;
  }[];
  peak_hours?: { hour: number; orders: number; sales: number }[];
  orders_by_status?: { status: string; count: number; amount: number }[];
  payment_methods?: { payment_method: string; count: number; amount: number }[];
  cash_by_staff?: {
    staff_id: string | null;
    staff_name: string;
    collection_count: number;
    collected_amount: number;
    refunded_amount: number;
  }[];
  cancellations?: {
    order_number: string;
    branch_name: string;
    table_number: string;
    total_amount: number;
    placed_at: string;
    reason: string | null;
  }[];
  refunds?: {
    receipt_number: string;
    order_number: string;
    amount: number;
    reason: string | null;
    performed_by_name: string;
    created_at: string;
  }[];
}

function roundMoney(value: number): number {
  return Number((value || 0).toFixed(2));
}

export const supabaseAnalyticsRepository: AnalyticsRepository = {
  async resolveTimezone(restaurantId: string, branchId: string | null): Promise<string> {
    if (branchId) {
      const { data } = await supabaseAdmin
        .from("branches")
        .select("timezone")
        .eq("restaurant_id", restaurantId)
        .eq("id", branchId)
        .maybeSingle();
      if (data?.timezone) return data.timezone;
    }

    const { data } = await supabaseAdmin
      .from("branches")
      .select("timezone")
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    return data?.timezone || "UTC";
  },

  async getDashboardAnalytics(input) {
    const { data, error } = await supabaseAdmin.rpc("get_restaurant_analytics", {
      p_restaurant_id: input.restaurantId,
      p_branch_id: input.branchId,
      p_start_at: input.range.startAtIso,
      p_end_at: input.range.endAtIso,
      p_prev_start_at: input.range.prevStartAtIso,
      p_prev_end_at: input.range.prevEndAtIso,
      p_timezone: input.range.timezone,
      p_granularity: input.granularity,
    });

    if (error) {
      throw new Error(`Failed to load analytics: ${error.message}`);
    }

    const raw = (data ?? {}) as RawAnalyticsRpcResult;
    const curRaw = raw.current ?? {};
    const prevRaw = raw.previous ?? {};

    const curSales = roundMoney(Number(curRaw.total_sales ?? 0));
    const curNonCancelled = Number(curRaw.non_cancelled_orders ?? 0);
    const current: AnalyticsKpiMetrics = {
      totalSales: curSales,
      totalOrders: Number(curRaw.total_orders ?? 0),
      nonCancelledOrders: curNonCancelled,
      averageOrderValue: curNonCancelled > 0 ? roundMoney(curSales / curNonCancelled) : 0,
      paidPaymentsAmount: roundMoney(Number(curRaw.paid_payments_amount ?? 0)),
      paidPaymentsCount: Number(curRaw.paid_payments_count ?? 0),
      pendingPaymentsAmount: roundMoney(Number(curRaw.pending_payments_amount ?? 0)),
      pendingPaymentsCount: Number(curRaw.pending_payments_count ?? 0),
      refundedAmount: roundMoney(Number(curRaw.refunded_amount ?? 0)),
      cancelledOrders: Number(curRaw.cancelled_orders ?? 0),
    };

    const prevSales = roundMoney(Number(prevRaw.total_sales ?? 0));
    const prevNonCancelled = Number(prevRaw.non_cancelled_orders ?? 0);
    const previous = {
      totalSales: prevSales,
      totalOrders: Number(prevRaw.total_orders ?? 0),
      nonCancelledOrders: prevNonCancelled,
      averageOrderValue: prevNonCancelled > 0 ? roundMoney(prevSales / prevNonCancelled) : 0,
      paidPaymentsAmount: roundMoney(Number(prevRaw.paid_payments_amount ?? 0)),
      refundedAmount: roundMoney(Number(prevRaw.refunded_amount ?? 0)),
      cancelledOrders: Number(prevRaw.cancelled_orders ?? 0),
    };

    const comparison = computeAnalyticsComparison(current, previous);

    const hourMap = new Map((raw.peak_hours ?? []).map((h) => [Number(h.hour), h]));
    const peakHours = Array.from({ length: 24 }, (_, hour) => {
      const hit = hourMap.get(hour);
      return {
        hour,
        label: `${String(hour).padStart(2, "0")}:00`,
        orders: Number(hit?.orders ?? 0),
        sales: roundMoney(Number(hit?.sales ?? 0)),
      };
    });

    return {
      range: input.range,
      granularity: input.granularity,
      current,
      previous,
      comparison,
      timeSeries: (raw.time_series ?? []).map((pt) => ({
        bucket: pt.bucket,
        sales: roundMoney(Number(pt.sales ?? 0)),
        orders: Number(pt.orders ?? 0),
        collections: roundMoney(Number(pt.collections ?? 0)),
      })),
      topItems: (raw.top_items ?? []).map((it) => ({
        menuItemId: it.menu_item_id,
        itemName: it.item_name,
        quantitySold: Number(it.quantity_sold ?? 0),
        revenue: roundMoney(Number(it.revenue ?? 0)),
      })),
      leastItems: (raw.least_items ?? []).map((it) => ({
        menuItemId: it.menu_item_id,
        itemName: it.item_name,
        quantitySold: Number(it.quantity_sold ?? 0),
        revenue: roundMoney(Number(it.revenue ?? 0)),
      })),
      categorySales: (raw.category_sales ?? []).map((cat) => ({
        categoryId: cat.category_id,
        categoryName: cat.category_name,
        quantitySold: Number(cat.quantity_sold ?? 0),
        revenue: roundMoney(Number(cat.revenue ?? 0)),
      })),
      peakHours,
      ordersByStatus: (raw.orders_by_status ?? []).map((s) => ({
        status: s.status as OrderStatus,
        count: Number(s.count ?? 0),
        amount: roundMoney(Number(s.amount ?? 0)),
      })),
      paymentMethods: (raw.payment_methods ?? []).map((m) => ({
        paymentMethod: m.payment_method as OrderPaymentMethod,
        count: Number(m.count ?? 0),
        amount: roundMoney(Number(m.amount ?? 0)),
      })),
      cashByStaff: (raw.cash_by_staff ?? []).map((st) => ({
        staffId: st.staff_id,
        staffName: st.staff_name,
        collectionCount: Number(st.collection_count ?? 0),
        collectedAmount: roundMoney(Number(st.collected_amount ?? 0)),
        refundedAmount: roundMoney(Number(st.refunded_amount ?? 0)),
      })),
      cancellations: (raw.cancellations ?? []).map((c) => ({
        orderNumber: c.order_number,
        branchName: c.branch_name,
        tableNumber: c.table_number,
        totalAmount: roundMoney(Number(c.total_amount ?? 0)),
        placedAt: c.placed_at,
        reason: c.reason,
      })),
      refunds: (raw.refunds ?? []).map((r) => ({
        receiptNumber: r.receipt_number,
        orderNumber: r.order_number,
        amount: roundMoney(Number(r.amount ?? 0)),
        reason: r.reason,
        performedByName: r.performed_by_name,
        createdAt: r.created_at,
      })),
    };
  },
};
