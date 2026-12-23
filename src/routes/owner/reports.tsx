import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  BarChart3,
  Calendar,
  Download,
  Printer,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import {
  DashboardLoadingSkeleton,
  EmptyState,
  ErrorAlert,
  PageHeader,
} from "@/components/shared/page-states";
import { Button } from "@/components/ui/button";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Input } from "@/components/ui/input";
import { useViewerSession } from "@/lib/auth/client-auth";
import { formatCurrency } from "@/lib/validation/price";
import {
  exportAnalyticsCsvFn,
  getRestaurantAnalyticsFn,
} from "@/modules/analytics/analytics.functions";
import type {
  AnalyticsCsvReportType,
  AnalyticsDatePreset,
  AnalyticsGranularity,
} from "@/modules/analytics/analytics.types";
import { getBranchesFn } from "@/modules/branches/branch.functions";

export const Route = createFileRoute("/owner/reports")({
  head: () => ({
    meta: [{ title: "Reports & Analytics — DineFlow" }],
  }),
  component: ReportsAnalyticsScreen,
});

const PRESET_OPTIONS: { key: AnalyticsDatePreset; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "last_7_days", label: "Last 7 Days" },
  { key: "last_30_days", label: "Last 30 Days" },
  { key: "this_month", label: "This Month" },
  { key: "previous_month", label: "Previous Month" },
  { key: "custom", label: "Custom" },
];

const salesChartConfig = {
  sales: { label: "Sales (PKR)", color: "#2563eb" },
  collections: { label: "Cash Collected (PKR)", color: "#10b981" },
} satisfies ChartConfig;

const ordersChartConfig = {
  orders: { label: "Orders", color: "#2563eb" },
} satisfies ChartConfig;

const peakHoursChartConfig = {
  orders: { label: "Orders", color: "#0ea5e9" },
} satisfies ChartConfig;

function DeltaPill({
  deltaPct,
  invertGood = false,
}: {
  deltaPct: number | null;
  invertGood?: boolean;
}) {
  if (deltaPct === null) return null;
  const isPositive = deltaPct >= 0;
  const isGood = invertGood ? !isPositive : isPositive;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
        isGood ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
      }`}
    >
      {isPositive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {isPositive ? "+" : ""}
      {deltaPct}%
    </span>
  );
}

function ReportsAnalyticsScreen() {
  const viewer = useViewerSession();

  const membership = viewer.data?.memberships.find(
    (m) => m.role === "owner" || m.role === "manager",
  );
  const restaurantId = membership?.restaurantId ?? "";

  const [preset, setPreset] = useState<AnalyticsDatePreset>("last_7_days");
  const [granularity, setGranularity] = useState<AnalyticsGranularity>("day");
  const [branchId, setBranchId] = useState<string>("");
  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [exportingType, setExportingType] = useState<AnalyticsCsvReportType | null>(null);

  const branchesQuery = useQuery({
    queryKey: ["dineflow", "owner", "branches", restaurantId],
    queryFn: () => getBranchesFn({ data: { restaurantId } }),
    enabled: Boolean(restaurantId),
  });

  const analyticsReady =
    Boolean(restaurantId) &&
    (preset !== "custom" || (Boolean(customStartDate) && Boolean(customEndDate)));

  const analyticsQuery = useQuery({
    queryKey: [
      "dineflow",
      "analytics",
      restaurantId,
      branchId,
      preset,
      granularity,
      customStartDate,
      customEndDate,
    ],
    queryFn: () =>
      getRestaurantAnalyticsFn({
        data: {
          restaurantId,
          branchId: branchId || null,
          preset,
          granularity,
          customStartDate: preset === "custom" ? customStartDate : null,
          customEndDate: preset === "custom" ? customEndDate : null,
        },
      }),
    enabled: analyticsReady,
  });

  const handleExportCsv = async (reportType: AnalyticsCsvReportType) => {
    if (!restaurantId || exportingType) return;
    setExportingType(reportType);
    try {
      const res = await exportAnalyticsCsvFn({
        data: {
          restaurantId,
          branchId: branchId || null,
          preset,
          granularity,
          customStartDate: preset === "custom" ? customStartDate : null,
          customEndDate: preset === "custom" ? customEndDate : null,
          reportType,
        },
      });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }

      const blob = new Blob([res.data.csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.data.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(`Exported ${res.data.filename}`);
    } finally {
      setExportingType(null);
    }
  };

  if (viewer.isLoading) {
    return <DashboardLoadingSkeleton />;
  }

  if (!membership) {
    return (
      <ErrorAlert message="Reports & Analytics are restricted to Restaurant Owners and Managers." />
    );
  }

  const branches = branchesQuery.data?.ok ? branchesQuery.data.data : [];
  const data = analyticsQuery.data?.ok ? analyticsQuery.data.data : null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Business Intelligence"
        title="Reports & Analytics"
        description="Sales, cash collections, historical product performance, and operational metrics."
        actions={
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void window.print()}
            >
              <Printer className="mr-1.5 h-4 w-4" />
              Print Report
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={Boolean(exportingType) || !data}
              onClick={() => void handleExportCsv("summary")}
            >
              <Download className="mr-1.5 h-4 w-4" />
              Export Sales CSV
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void analyticsQuery.refetch()}
            >
              <RefreshCw className="mr-1.5 h-4 w-4" />
              Refresh
            </Button>
          </div>
        }
      />

      {/* Filters Bar */}
      <div className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-2xs print:hidden">
        <div className="flex flex-wrap gap-1.5">
          {PRESET_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setPreset(opt.key)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                preset === opt.key
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-muted-foreground hover:text-foreground"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {preset === "custom" ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <Input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="h-8 w-40"
              />
              <span>to</span>
              <Input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="h-8 w-40"
              />
            </div>
          ) : null}

          <select
            value={granularity}
            onChange={(e) => setGranularity(e.target.value as AnalyticsGranularity)}
            aria-label="Chart granularity"
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs font-medium"
          >
            <option value="day">Daily Trend</option>
            <option value="week">Weekly Trend</option>
            <option value="month">Monthly Trend</option>
          </select>

          {branches.length > 0 ? (
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              aria-label="Filter by branch"
              className="h-8 rounded-md border border-input bg-background px-2.5 text-xs font-medium"
            >
              <option value="">All Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          ) : null}

          {data ? (
            <span className="ml-auto text-xs text-muted-foreground">
              {data.range.startDateLocal} to {data.range.endDateLocal} ({data.range.timezone})
            </span>
          ) : null}
        </div>
      </div>

      {analyticsQuery.isLoading ? (
        <DashboardLoadingSkeleton />
      ) : analyticsQuery.data && !analyticsQuery.data.ok ? (
        <ErrorAlert message={analyticsQuery.data.error.message} />
      ) : !data ? (
        <EmptyState
          icon={BarChart3}
          title="Select a valid date range"
          description="Choose a start and end date to load analytics."
        />
      ) : (
        <>
          {/* KPI Summary Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-border bg-card p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Total Sales</span>
                <DeltaPill deltaPct={data.comparison.totalSalesDeltaPct} />
              </div>
              <p className="mt-2 text-2xl font-bold text-foreground">
                {formatCurrency(data.current.totalSales)}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Non-cancelled orders placed in period
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Total Orders</span>
                <DeltaPill deltaPct={data.comparison.totalOrdersDeltaPct} />
              </div>
              <p className="mt-2 text-2xl font-bold text-foreground">{data.current.totalOrders}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {data.current.nonCancelledOrders} active/completed ·{" "}
                {data.current.cancelledOrders} cancelled
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">
                  Average Order Value
                </span>
                <DeltaPill deltaPct={data.comparison.averageOrderValueDeltaPct} />
              </div>
              <p className="mt-2 text-2xl font-bold text-foreground">
                {formatCurrency(data.current.averageOrderValue)}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Total sales ÷ non-cancelled orders
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Paid Payments</span>
                <DeltaPill deltaPct={data.comparison.paidPaymentsDeltaPct} />
              </div>
              <p className="mt-2 text-2xl font-bold text-emerald-700">
                {formatCurrency(data.current.paidPaymentsAmount)}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {data.current.paidPaymentsCount} cash collections recorded
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 shadow-2xs">
              <span className="text-xs font-medium text-muted-foreground">Pending Payments</span>
              <p className="mt-2 text-2xl font-bold text-amber-700">
                {formatCurrency(data.current.pendingPaymentsAmount)}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {data.current.pendingPaymentsCount} unpaid non-cancelled orders
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Refunded Amount</span>
                <DeltaPill deltaPct={data.comparison.refundedAmountDeltaPct} invertGood />
              </div>
              <p className="mt-2 text-2xl font-bold text-rose-700">
                {formatCurrency(data.current.refundedAmount)}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Manual cash refunds in period
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Cancelled Orders</span>
                <DeltaPill deltaPct={data.comparison.cancelledOrdersDeltaPct} invertGood />
              </div>
              <p className="mt-2 text-2xl font-bold text-rose-700">
                {data.current.cancelledOrders}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Excluded from total sales &amp; AOV
              </p>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Sales & Collections Trend */}
            <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs">
              <h2 className="text-sm font-bold text-foreground">
                Sales &amp; Cash Collection Trend
              </h2>
              <p className="text-xs text-muted-foreground">
                Non-cancelled order sales vs. collected cash payments
              </p>
              {data.timeSeries.length === 0 ? (
                <p className="py-12 text-center text-xs text-muted-foreground">
                  No sales data in this period.
                </p>
              ) : (
                <ChartContainer config={salesChartConfig} className="mt-4 h-64 w-full">
                  <AreaChart data={data.timeSeries}>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="bucket" tickLine={false} axisLine={false} />
                    <YAxis tickLine={false} axisLine={false} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Area
                      type="monotone"
                      dataKey="sales"
                      stroke="var(--color-sales)"
                      fill="var(--color-sales)"
                      fillOpacity={0.15}
                    />
                    <Area
                      type="monotone"
                      dataKey="collections"
                      stroke="var(--color-collections)"
                      fill="var(--color-collections)"
                      fillOpacity={0.12}
                    />
                  </AreaChart>
                </ChartContainer>
              )}
            </div>

            {/* Order Volume Trend */}
            <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs">
              <h2 className="text-sm font-bold text-foreground">Order Volume Trend</h2>
              <p className="text-xs text-muted-foreground">Total orders placed per bucket</p>
              {data.timeSeries.length === 0 ? (
                <p className="py-12 text-center text-xs text-muted-foreground">
                  No order volume in this period.
                </p>
              ) : (
                <ChartContainer config={ordersChartConfig} className="mt-4 h-64 w-full">
                  <BarChart data={data.timeSeries}>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="bucket" tickLine={false} axisLine={false} />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Bar dataKey="orders" fill="var(--color-orders)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ChartContainer>
              )}
            </div>

            {/* Peak Ordering Hours */}
            <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs">
              <h2 className="text-sm font-bold text-foreground">Peak Ordering Hours</h2>
              <p className="text-xs text-muted-foreground">
                Hourly order distribution in {data.range.timezone}
              </p>
              <ChartContainer config={peakHoursChartConfig} className="mt-4 h-64 w-full">
                <BarChart data={data.peakHours}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} interval={2} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="orders" fill="var(--color-orders)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ChartContainer>
            </div>

            {/* Status & Payment Method Breakdown */}
            <div className="space-y-5 rounded-2xl border border-border bg-card p-5 shadow-2xs">
              <div>
                <h2 className="text-sm font-bold text-foreground">Orders by Status</h2>
                <div className="mt-3 space-y-2 text-xs">
                  {data.ordersByStatus.length === 0 ? (
                    <p className="text-muted-foreground">No orders in period.</p>
                  ) : (
                    data.ordersByStatus.map((row) => (
                      <div
                        key={row.status}
                        className="flex items-center justify-between rounded-lg bg-secondary/40 px-3 py-2"
                      >
                        <span className="font-semibold capitalize">{row.status}</span>
                        <span>
                          {row.count} orders · {formatCurrency(row.amount)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div>
                <h2 className="text-sm font-bold text-foreground">Payment Method Breakdown</h2>
                <div className="mt-3 space-y-2 text-xs">
                  {data.paymentMethods.length === 0 ? (
                    <p className="text-muted-foreground">No payments collected in period.</p>
                  ) : (
                    data.paymentMethods.map((pm) => (
                      <div
                        key={pm.paymentMethod}
                        className="flex items-center justify-between rounded-lg bg-secondary/40 px-3 py-2"
                      >
                        <span className="font-semibold">
                          {pm.paymentMethod === "cash_at_table"
                            ? "Cash at Table"
                            : "Cash at Counter"}
                        </span>
                        <span>
                          {pm.count} payments · {formatCurrency(pm.amount)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Menu & Product Analytics */}
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-foreground">Top-Selling Items</h2>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs print:hidden"
                  onClick={() => void handleExportCsv("items")}
                >
                  <Download className="mr-1 h-3 w-3" />
                  CSV
                </Button>
              </div>
              <div className="mt-3 space-y-2 text-xs">
                {data.topItems.length === 0 ? (
                  <p className="text-muted-foreground">No item sales yet.</p>
                ) : (
                  data.topItems.map((it, idx) => (
                    <div key={`${it.menuItemId}-${idx}`} className="flex justify-between gap-2">
                      <span className="truncate font-medium">
                        {idx + 1}. {it.itemName}
                      </span>
                      <span className="shrink-0 text-muted-foreground">
                        {it.quantitySold} sold · {formatCurrency(it.revenue)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs">
              <h2 className="text-sm font-bold text-foreground">Least-Selling Items</h2>
              <div className="mt-3 space-y-2 text-xs">
                {data.leastItems.length === 0 ? (
                  <p className="text-muted-foreground">No active menu items.</p>
                ) : (
                  data.leastItems.map((it) => (
                    <div key={it.menuItemId} className="flex justify-between gap-2">
                      <span className="truncate font-medium">{it.itemName}</span>
                      <span className="shrink-0 text-muted-foreground">
                        {it.quantitySold} sold · {formatCurrency(it.revenue)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs">
              <h2 className="text-sm font-bold text-foreground">Category-Wise Sales</h2>
              <div className="mt-3 space-y-2 text-xs">
                {data.categorySales.length === 0 ? (
                  <p className="text-muted-foreground">No category sales yet.</p>
                ) : (
                  data.categorySales.map((cat) => (
                    <div key={cat.categoryId} className="flex justify-between gap-2">
                      <span className="truncate font-medium">{cat.categoryName}</span>
                      <span className="shrink-0 text-muted-foreground">
                        {cat.quantitySold} items · {formatCurrency(cat.revenue)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Operational Reports */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-foreground">Cash Collected by Staff</h2>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs print:hidden"
                  onClick={() => void handleExportCsv("staff_cash")}
                >
                  <Download className="mr-1 h-3 w-3" />
                  CSV
                </Button>
              </div>
              <div className="mt-3 space-y-2 text-xs">
                {data.cashByStaff.length === 0 ? (
                  <p className="text-muted-foreground">No collections in period.</p>
                ) : (
                  data.cashByStaff.map((st, idx) => (
                    <div
                      key={st.staffId ?? `staff-${idx}`}
                      className="flex items-center justify-between rounded-lg bg-secondary/40 px-3 py-2"
                    >
                      <span className="font-semibold">{st.staffName}</span>
                      <span>
                        {st.collectionCount} tx · {formatCurrency(st.collectedAmount)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-foreground">
                  Cancellations &amp; Manual Refunds
                </h2>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs print:hidden"
                  onClick={() => void handleExportCsv("cancellations_refunds")}
                >
                  <Download className="mr-1 h-3 w-3" />
                  CSV
                </Button>
              </div>
              <div className="mt-3 max-h-60 space-y-2 overflow-y-auto text-xs">
                {data.cancellations.length === 0 && data.refunds.length === 0 ? (
                  <p className="text-muted-foreground">
                    No cancellations or refunds in this period.
                  </p>
                ) : (
                  <>
                    {data.cancellations.map((c) => (
                      <div
                        key={c.orderNumber}
                        className="rounded-lg border border-rose-200 bg-rose-50/50 p-2.5"
                      >
                        <div className="flex justify-between font-semibold text-rose-800">
                          <span>Cancelled · {c.orderNumber}</span>
                          <span>{formatCurrency(c.totalAmount)}</span>
                        </div>
                        <p className="text-muted-foreground">
                          {c.branchName} · Table #{c.tableNumber}
                          {c.reason ? ` · ${c.reason}` : ""}
                        </p>
                      </div>
                    ))}
                    {data.refunds.map((r, idx) => (
                      <div
                        key={`${r.receiptNumber}-${idx}`}
                        className="rounded-lg border border-amber-200 bg-amber-50/50 p-2.5"
                      >
                        <div className="flex justify-between font-semibold text-amber-900">
                          <span>Refund · {r.receiptNumber}</span>
                          <span>{formatCurrency(r.amount)}</span>
                        </div>
                        <p className="text-muted-foreground">
                          Order {r.orderNumber} · By {r.performedByName}
                          {r.reason ? ` · ${r.reason}` : ""}
                        </p>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
