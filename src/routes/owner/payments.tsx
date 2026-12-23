import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Banknote,
  CheckCircle2,
  History,
  Loader2,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
} from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  DashboardLoadingSkeleton,
  EmptyState,
  ErrorAlert,
  PageHeader,
} from "@/components/shared/page-states";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { useViewerSession } from "@/lib/auth/client-auth";
import { formatCurrency } from "@/lib/validation/price";
import { getBranchesFn } from "@/modules/branches/branch.functions";
import { generateIdempotencyKey } from "@/modules/orders/use-guest-cart";
import { calculateCashChange } from "@/modules/payments/payment-math";
import {
  collectCashPaymentFn,
  getDigitalReceiptFn,
  listPaymentHistoryFn,
  listUnpaidOrdersFn,
  refundCashPaymentFn,
} from "@/modules/payments/payment.functions";
import type {
  DigitalReceiptView,
  PaymentRecordView,
  UnpaidOrderView,
} from "@/modules/payments/payment.types";
import type { OrderPaymentMethod, RestaurantRole } from "@/types/domain";

export const Route = createFileRoute("/owner/payments")({
  head: () => ({
    meta: [{ title: "Payments & Receipts — DineFlow" }],
  }),
  component: PaymentsDashboardScreen,
});

type ActiveTab = "collect" | "history";

function PaymentsDashboardScreen() {
  const viewer = useViewerSession();
  const queryClient = useQueryClient();

  const membership = viewer.data?.memberships.find(
    (m) => m.role === "owner" || m.role === "manager" || m.role === "staff",
  );
  const restaurantId = membership?.restaurantId ?? "";
  const userRole: RestaurantRole = membership?.role ?? "staff";
  const isRestaurantActive = membership?.restaurant.status === "active";
  const canRefund = userRole === "owner" || userRole === "manager";

  const [activeTab, setActiveTab] = useState<ActiveTab>("collect");
  const [branchFilter, setBranchFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState<"" | OrderPaymentMethod>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [tableFilter, setTableFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "" | "paid" | "partially_refunded" | "refunded"
  >("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Collect Payment Modal State
  const [collectingOrder, setCollectingOrder] = useState<UnpaidOrderView | null>(null);
  const [collectMethod, setCollectMethod] = useState<OrderPaymentMethod>("cash_at_table");
  const [cashReceivedInput, setCashReceivedInput] = useState("");
  const [collectIdempotencyKey, setCollectIdempotencyKey] = useState("");
  const [collectingBusy, setCollectingBusy] = useState(false);
  const [collectError, setCollectError] = useState<string | null>(null);
  const [successPayment, setSuccessPayment] = useState<PaymentRecordView | null>(null);

  // Payment Details & Ledger Modal
  const [detailReceipt, setDetailReceipt] = useState<DigitalReceiptView | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Refund / Reversal Modal
  const [refundTarget, setRefundTarget] = useState<PaymentRecordView | null>(null);
  const [refundAmountInput, setRefundAmountInput] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundBusy, setRefundBusy] = useState(false);
  const [refundError, setRefundError] = useState<string | null>(null);

  const branchesQuery = useQuery({
    queryKey: ["dineflow", "owner", "branches", restaurantId],
    queryFn: () => getBranchesFn({ data: { restaurantId } }),
    enabled: Boolean(restaurantId) && (userRole === "owner" || userRole === "manager"),
  });

  const unpaidQuery = useQuery({
    queryKey: [
      "dineflow",
      "payments",
      "unpaid",
      restaurantId,
      branchFilter,
      methodFilter,
      tableFilter,
      dateFilter,
      searchQuery,
    ],
    queryFn: () =>
      listUnpaidOrdersFn({
        data: {
          restaurantId,
          branchId: branchFilter || null,
          paymentMethod: methodFilter || null,
          tableNumber: tableFilter.trim() || null,
          date: dateFilter || null,
          search: searchQuery.trim() || null,
        },
      }),
    enabled: Boolean(restaurantId) && activeTab === "collect",
  });

  const historyQuery = useQuery({
    queryKey: [
      "dineflow",
      "payments",
      "history",
      restaurantId,
      branchFilter,
      methodFilter,
      statusFilter,
      dateFrom,
      dateTo,
      searchQuery,
    ],
    queryFn: () =>
      listPaymentHistoryFn({
        data: {
          restaurantId,
          branchId: branchFilter || null,
          paymentMethod: methodFilter || null,
          paymentStatus: statusFilter || null,
          dateFrom: dateFrom || null,
          dateTo: dateTo || null,
          search: searchQuery.trim() || null,
        },
      }),
    enabled: Boolean(restaurantId) && activeTab === "history",
  });

  const openCollectModal = (order: UnpaidOrderView) => {
    setCollectingOrder(order);
    setCollectMethod(order.paymentMethod);
    setCashReceivedInput(order.totalAmount.toFixed(2));
    setCollectIdempotencyKey(generateIdempotencyKey());
    setCollectError(null);
    setSuccessPayment(null);
  };

  const liveChange = useMemo(() => {
    if (!collectingOrder) return { sufficient: false, changeAmount: 0 };
    const parsed = Number(cashReceivedInput);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return { sufficient: false, changeAmount: 0 };
    }
    try {
      return calculateCashChange({
        payableTotal: collectingOrder.totalAmount,
        amountReceived: parsed,
      });
    } catch {
      return { sufficient: false, changeAmount: 0 };
    }
  }, [collectingOrder, cashReceivedInput]);

  const handleConfirmPayment = async () => {
    if (!collectingOrder || collectingBusy) return;
    setCollectingBusy(true);
    setCollectError(null);

    try {
      const res = await collectCashPaymentFn({
        data: {
          restaurantId,
          orderId: collectingOrder.id,
          idempotencyKey: collectIdempotencyKey,
          paymentMethod: collectMethod,
          amountReceived: cashReceivedInput,
        },
      });

      if (!res.ok) {
        setCollectError(res.error.message);
        return;
      }

      setSuccessPayment(res.data.payment);
      toast.success(`Payment confirmed · Receipt ${res.data.payment.receiptNumber}`);
      await queryClient.invalidateQueries({ queryKey: ["dineflow", "payments"] });
      await queryClient.invalidateQueries({ queryKey: ["dineflow", "kitchen"] });
    } finally {
      setCollectingBusy(false);
    }
  };

  const handleOpenDetails = async (payment: PaymentRecordView) => {
    setDetailLoading(true);
    setDetailReceipt(null);
    try {
      const res = await getDigitalReceiptFn({
        data: { restaurantId, paymentId: payment.id },
      });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      setDetailReceipt(res.data);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleOpenRefund = (payment: PaymentRecordView) => {
    const remaining = Math.max(0, payment.amount - payment.refundedAmount);
    setRefundTarget(payment);
    setRefundAmountInput(remaining.toFixed(2));
    setRefundReason("");
    setRefundError(null);
  };

  const handleConfirmRefund = async () => {
    if (!refundTarget || refundBusy) return;
    setRefundBusy(true);
    setRefundError(null);

    try {
      const res = await refundCashPaymentFn({
        data: {
          restaurantId,
          paymentId: refundTarget.id,
          refundAmount: refundAmountInput,
          reason: refundReason,
        },
      });

      if (!res.ok) {
        setRefundError(res.error.message);
        return;
      }

      toast.success(`Manual cash refund recorded for ${refundTarget.receiptNumber}.`);
      setRefundTarget(null);
      await queryClient.invalidateQueries({ queryKey: ["dineflow", "payments"] });
    } finally {
      setRefundBusy(false);
    }
  };

  const branches = branchesQuery.data?.ok ? branchesQuery.data.data : [];
  const unpaidOrders = unpaidQuery.data?.ok ? unpaidQuery.data.data.orders : [];
  const paymentHistory = historyQuery.data?.ok ? historyQuery.data.data.payments : [];

  if (viewer.isLoading) {
    return <DashboardLoadingSkeleton />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Cashier & Table Billing"
        title="Cash Payments & Digital Receipts"
        description="Collect cash at table or counter, issue snapshot receipts, and manage authorized refunds."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              void queryClient.invalidateQueries({ queryKey: ["dineflow", "payments"] })
            }
          >
            <RefreshCw className="mr-1.5 h-4 w-4" />
            Refresh
          </Button>
        }
      />

      {/* Tab Switcher & Filters */}
      <div className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-2xs">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("collect")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === "collect"
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            <Banknote className="h-4 w-4" />
            Unpaid Orders ({unpaidOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
              activeTab === "history"
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            <History className="h-4 w-4" />
            Payment History
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === "collect"
                  ? "Search order # (e.g. DF-...)"
                  : "Search order #, receipt #, or table..."
              }
              className="pl-9"
            />
          </div>

          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value as "" | OrderPaymentMethod)}
            aria-label="Filter by payment method"
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">All Methods</option>
            <option value="cash_at_table">Cash at Table</option>
            <option value="cash_at_counter">Cash at Counter</option>
          </select>

          {branches.length > 0 ? (
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              aria-label="Filter by branch"
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">All Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          ) : null}

          {activeTab === "collect" ? (
            <Input
              placeholder="Table # (e.g. T1)"
              value={tableFilter}
              onChange={(e) => setTableFilter(e.target.value)}
            />
          ) : (
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value as "" | "paid" | "partially_refunded" | "refunded",
                )
              }
              aria-label="Filter by payment status"
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">All Statuses</option>
              <option value="paid">Paid</option>
              <option value="partially_refunded">Partially Refunded</option>
              <option value="refunded">Refunded</option>
            </select>
          )}
        </div>

        {activeTab === "collect" ? (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>Order Date:</span>
            <Input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="h-8 w-44"
            />
            {dateFilter ? (
              <Button type="button" variant="ghost" size="sm" onClick={() => setDateFilter("")}>
                Clear
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>From:</span>
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-8 w-40"
            />
            <span>To:</span>
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-8 w-40"
            />
          </div>
        )}
      </div>

      {/* Collect Payments Tab */}
      {activeTab === "collect" ? (
        unpaidQuery.isLoading ? (
          <DashboardLoadingSkeleton />
        ) : unpaidQuery.data && !unpaidQuery.data.ok ? (
          <ErrorAlert message={unpaidQuery.data.error.message} />
        ) : unpaidOrders.length === 0 ? (
          <EmptyState
            icon={Banknote}
            title="No unpaid orders"
            description="All active table and counter orders have been settled."
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {unpaidOrders.map((order) => (
              <div
                key={order.id}
                className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-2xs"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-sm font-bold text-foreground">
                        {order.orderNumber}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {order.branchName} · Table #{order.tableNumber}
                      </p>
                    </div>
                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 capitalize">
                      {order.orderStatus}
                    </span>
                  </div>

                  <div className="rounded-xl bg-secondary/40 p-3 text-xs">
                    <div className="flex justify-between text-muted-foreground">
                      <span>Method</span>
                      <span className="font-medium text-foreground">
                        {order.paymentMethod === "cash_at_table"
                          ? "Cash at Table"
                          : "Cash at Counter"}
                      </span>
                    </div>
                    <div className="mt-1 flex justify-between text-muted-foreground">
                      <span>Items</span>
                      <span className="font-medium text-foreground">
                        {order.items.reduce((acc, i) => acc + i.quantity, 0)} items
                      </span>
                    </div>
                    <Separator className="my-2" />
                    <div className="flex justify-between text-sm font-bold text-foreground">
                      <span>Total Due</span>
                      <span>{formatCurrency(order.totalAmount)}</span>
                    </div>
                  </div>
                </div>

                <Button
                  type="button"
                  className="mt-4 w-full"
                  disabled={!isRestaurantActive}
                  onClick={() => openCollectModal(order)}
                >
                  <Banknote className="mr-2 h-4 w-4" />
                  Collect Cash Payment
                </Button>
              </div>
            ))}
          </div>
        )
      ) : null}

      {/* Payment History Tab */}
      {activeTab === "history" ? (
        historyQuery.isLoading ? (
          <DashboardLoadingSkeleton />
        ) : historyQuery.data && !historyQuery.data.ok ? (
          <ErrorAlert message={historyQuery.data.error.message} />
        ) : paymentHistory.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No payment transactions yet"
            description="Completed cash collections and receipts will appear here."
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-2xs">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/40 text-xs font-semibold text-muted-foreground uppercase">
                <tr>
                  <th className="px-4 py-3">Receipt / Order</th>
                  <th className="px-4 py-3">Branch &amp; Table</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Collected By</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {paymentHistory.map((p) => (
                  <tr key={p.id} className="hover:bg-secondary/20">
                    <td className="px-4 py-3">
                      <p className="font-mono text-xs font-bold text-foreground">
                        {p.receiptNumber}
                      </p>
                      <p className="text-xs text-muted-foreground">{p.orderNumber}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium text-foreground">{p.branchName}</p>
                      <p className="text-muted-foreground">Table #{p.tableNumber}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {p.paymentMethod === "cash_at_table" ? "Cash at Table" : "Cash at Counter"}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-semibold text-foreground">{formatCurrency(p.amount)}</p>
                      {p.refundedAmount > 0 ? (
                        <p className="text-rose-700">
                          Refunded: {formatCurrency(p.refundedAmount)}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.paymentStatus} />
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      <p className="font-medium text-foreground">{p.receivedByName ?? "Staff"}</p>
                      <p>{new Date(p.receivedAt).toLocaleString()}</p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-1.5">
                        <Button asChild variant="outline" size="sm">
                          <Link to="/owner/receipts/$paymentId" params={{ paymentId: p.id }}>
                            <Printer className="mr-1 h-3.5 w-3.5" />
                            Receipt
                          </Link>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleOpenDetails(p)}
                        >
                          Details
                        </Button>
                        {canRefund && p.paymentStatus !== "refunded" && isRestaurantActive ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="border-rose-200 text-rose-700 hover:bg-rose-50"
                            onClick={() => handleOpenRefund(p)}
                          >
                            <RotateCcw className="mr-1 h-3.5 w-3.5" />
                            Refund
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}

      {/* Collect Payment & Payment Success Dialog */}
      <Dialog
        open={Boolean(collectingOrder)}
        onOpenChange={(open) => (!open && !collectingBusy ? setCollectingOrder(null) : undefined)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          {successPayment ? (
            <div className="space-y-5 py-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-foreground">Payment Confirmed</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Receipt {successPayment.receiptNumber} · Order {successPayment.orderNumber}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-secondary/40 p-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Order Total</span>
                  <span className="font-semibold">{formatCurrency(successPayment.amount)}</span>
                </div>
                <div className="mt-1.5 flex justify-between">
                  <span className="text-muted-foreground">Cash Received</span>
                  <span className="font-semibold">
                    {formatCurrency(successPayment.amountReceived)}
                  </span>
                </div>
                <Separator className="my-2" />
                <div className="flex justify-between text-base font-bold text-emerald-700">
                  <span>Change Due</span>
                  <span>{formatCurrency(successPayment.changeAmount)}</span>
                </div>
              </div>
              <div className="flex flex-wrap justify-center gap-2.5">
                <Button asChild size="lg">
                  <Link
                    to="/owner/receipts/$paymentId"
                    params={{ paymentId: successPayment.id }}
                  >
                    <Printer className="mr-2 h-4 w-4" />
                    View &amp; Print Receipt
                  </Link>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={() => setCollectingOrder(null)}
                >
                  Done
                </Button>
              </div>
            </div>
          ) : collectingOrder ? (
            <>
              <DialogHeader>
                <DialogTitle>Collect Cash · {collectingOrder.orderNumber}</DialogTitle>
                <DialogDescription>
                  {collectingOrder.branchName} · Table #{collectingOrder.tableNumber}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2">
                {/* Itemized Order Breakdown */}
                <div className="rounded-xl border border-border bg-secondary/30 p-3.5 text-xs">
                  <div className="max-h-40 space-y-1.5 overflow-y-auto">
                    {collectingOrder.items.map((it) => (
                      <div key={it.id} className="flex justify-between gap-2">
                        <span className="text-foreground">
                          {it.quantity}× {it.itemName}
                          {it.variantName ? ` (${it.variantName})` : ""}
                        </span>
                        <span className="font-medium">{formatCurrency(it.lineTotal)}</span>
                      </div>
                    ))}
                  </div>
                  <Separator className="my-2.5" />
                  <div className="space-y-1">
                    <div className="flex justify-between text-muted-foreground">
                      <span>Subtotal</span>
                      <span>{formatCurrency(collectingOrder.subtotal)}</span>
                    </div>
                    {collectingOrder.taxAmount > 0 ? (
                      <div className="flex justify-between text-muted-foreground">
                        <span>Tax</span>
                        <span>{formatCurrency(collectingOrder.taxAmount)}</span>
                      </div>
                    ) : null}
                    {collectingOrder.serviceCharge > 0 ? (
                      <div className="flex justify-between text-muted-foreground">
                        <span>Service Charge</span>
                        <span>{formatCurrency(collectingOrder.serviceCharge)}</span>
                      </div>
                    ) : null}
                    <div className="flex justify-between pt-1 text-sm font-bold text-foreground">
                      <span>Payable Total</span>
                      <span>{formatCurrency(collectingOrder.totalAmount)}</span>
                    </div>
                  </div>
                </div>

                {/* Payment Method */}
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { key: "cash_at_table", label: "Cash at Table" },
                      { key: "cash_at_counter", label: "Cash at Counter" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setCollectMethod(m.key)}
                      className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                        collectMethod === m.key
                          ? "border-primary bg-primary/5 text-primary"
                          : "border-border bg-card text-foreground"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {/* Cash Received */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    Cash Received (PKR)
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={cashReceivedInput}
                    onChange={(e) => {
                      setCashReceivedInput(e.target.value);
                      setCollectError(null);
                    }}
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {[
                      collectingOrder.totalAmount,
                      Math.ceil(collectingOrder.totalAmount / 100) * 100,
                      Math.ceil(collectingOrder.totalAmount / 500) * 500,
                      Math.ceil(collectingOrder.totalAmount / 1000) * 1000,
                    ]
                      .filter((v, idx, arr) => arr.indexOf(v) === idx)
                      .map((preset) => (
                        <Button
                          key={preset}
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={() => setCashReceivedInput(preset.toFixed(2))}
                        >
                          {formatCurrency(preset)}
                        </Button>
                      ))}
                  </div>
                </div>

                {/* Change Preview */}
                <div
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm font-semibold ${
                    liveChange.sufficient
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-rose-200 bg-rose-50 text-rose-800"
                  }`}
                >
                  <span>{liveChange.sufficient ? "Change to Return" : "Insufficient Cash"}</span>
                  <span>
                    {liveChange.sufficient ? formatCurrency(liveChange.changeAmount) : "—"}
                  </span>
                </div>

                {collectError ? <ErrorAlert message={collectError} /> : null}
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={collectingBusy}
                  onClick={() => setCollectingOrder(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={collectingBusy || !liveChange.sufficient}
                  onClick={() => void handleConfirmPayment()}
                >
                  {collectingBusy ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Recording Payment…
                    </>
                  ) : (
                    "Confirm Cash Payment"
                  )}
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Payment Details & Immutable Transaction Ledger Modal */}
      <Dialog
        open={detailLoading || Boolean(detailReceipt)}
        onOpenChange={(open) => (!open ? setDetailReceipt(null) : undefined)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Payment Details · {detailReceipt?.payment.receiptNumber ?? "..."}
            </DialogTitle>
            <DialogDescription>
              Immutable transaction history and order snapshot.
            </DialogDescription>
          </DialogHeader>
          {detailLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : detailReceipt ? (
            <div className="space-y-4 text-xs">
              <div className="rounded-xl border border-border bg-secondary/30 p-3.5 space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Order</span>
                  <span className="font-semibold">{detailReceipt.order.orderNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total Paid</span>
                  <span className="font-semibold">
                    {formatCurrency(detailReceipt.payment.amount)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Cash Received / Change</span>
                  <span>
                    {formatCurrency(detailReceipt.payment.amountReceived)} /{" "}
                    {formatCurrency(detailReceipt.payment.changeAmount)}
                  </span>
                </div>
                {detailReceipt.payment.refundedAmount > 0 ? (
                  <div className="flex justify-between text-rose-700 font-semibold">
                    <span>Manual Cash Refunded</span>
                    <span>{formatCurrency(detailReceipt.payment.refundedAmount)}</span>
                  </div>
                ) : null}
              </div>

              <div className="space-y-2">
                <p className="font-semibold text-foreground">Transaction Ledger</p>
                {detailReceipt.transactions.map((tx) => (
                  <div key={tx.id} className="rounded-xl border border-border p-3">
                    <div className="flex items-center justify-between font-semibold">
                      <span className="capitalize">
                        {tx.transactionType === "cash_refund"
                          ? "Manual Cash Refund"
                          : "Cash Collection"}
                      </span>
                      <span>{formatCurrency(tx.amount)}</span>
                    </div>
                    <p className="mt-1 text-muted-foreground">
                      By {tx.performedByName ?? "Staff"} ·{" "}
                      {new Date(tx.createdAt).toLocaleString()}
                    </p>
                    {tx.reason ? <p className="mt-1 text-rose-700">Reason: {tx.reason}</p> : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Manual Cash Refund / Reversal Modal (Owner & Manager only) */}
      <Dialog
        open={Boolean(refundTarget)}
        onOpenChange={(open) => (!open && !refundBusy ? setRefundTarget(null) : undefined)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Record Manual Cash Refund</DialogTitle>
            <DialogDescription>
              Receipt {refundTarget?.receiptNumber} · Cash refunds are handled manually by staff
              and preserved in the audit ledger.
            </DialogDescription>
          </DialogHeader>

          {refundTarget ? (
            <div className="space-y-4 py-2">
              <div className="rounded-xl bg-secondary/40 p-3 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Original Paid Amount</span>
                  <span className="font-semibold">{formatCurrency(refundTarget.amount)}</span>
                </div>
                <div className="mt-1 flex justify-between">
                  <span className="text-muted-foreground">Already Refunded</span>
                  <span>{formatCurrency(refundTarget.refundedAmount)}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  Refund Amount (PKR)
                </label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={refundAmountInput}
                  onChange={(e) => setRefundAmountInput(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  Reason for Cash Refund *
                </label>
                <Textarea
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  maxLength={500}
                  rows={2}
                  placeholder="e.g., Item unavailable after payment, billing adjustment..."
                />
              </div>

              {refundError ? <ErrorAlert message={refundError} /> : null}
            </div>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={refundBusy}
              onClick={() => setRefundTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={refundBusy || refundReason.trim().length < 3}
              onClick={() => void handleConfirmRefund()}
            >
              {refundBusy ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Recording Refund…
                </>
              ) : (
                "Confirm Manual Cash Refund"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
