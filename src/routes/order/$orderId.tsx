import { createFileRoute, Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  RefreshCw,
  UtensilsCrossed,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/validation/price";
import type { OrderConfirmationView } from "@/modules/orders/order.types";
import type { OrderStatus } from "@/types/domain";

export const Route = createFileRoute("/order/$orderId")({
  head: () => ({
    meta: [{ title: "Order Status & Receipt — DineFlow" }],
  }),
  component: OrderConfirmationScreen,
});

const ORDER_STEPS: { key: OrderStatus; label: string; caption: string }[] = [
  { key: "placed", label: "Order Received", caption: "Sent to the restaurant" },
  { key: "confirmed", label: "Confirmed", caption: "Accepted by staff" },
  { key: "preparing", label: "Preparing", caption: "Kitchen is cooking your order" },
  { key: "ready", label: "Ready", caption: "Ready to be served" },
  { key: "served", label: "Served", caption: "Delivered to your table" },
];

const STATUS_INDEX: Record<OrderStatus, number> = {
  placed: 0,
  confirmed: 1,
  preparing: 2,
  ready: 3,
  served: 4,
  cancelled: -1,
};

function OrderConfirmationScreen() {
  const { orderId } = Route.useParams();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [order, setOrder] = useState<OrderConfirmationView | null>(null);

  const loadOrder = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setErrorMessage(null);

      try {
        const res = await fetch(`/api/guest/orders/${encodeURIComponent(orderId)}`, {
          method: "GET",
          credentials: "same-origin",
        });
        const payload = (await res.json()) as
          | { ok: true; data: OrderConfirmationView }
          | { ok: false; error: { message: string } };

        if (!payload.ok) {
          setErrorMessage(payload.error.message);
          setOrder(null);
          return;
        }

        setOrder(payload.data);
      } catch {
        if (!silent) {
          setErrorMessage("Unable to load your order confirmation right now.");
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [orderId],
  );

  useEffect(() => {
    void loadOrder(false);
  }, [loadOrder]);

  // Automatic status polling while order is in progress
  useEffect(() => {
    if (!order || order.status === "served" || order.status === "cancelled") return;
    const interval = setInterval(() => {
      void loadOrder(true);
    }, 8000);
    return () => clearInterval(interval);
  }, [order, loadOrder]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background px-4 py-8">
        <div className="mx-auto max-w-lg space-y-4">
          <Skeleton className="h-44 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (errorMessage || !order) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-sm sm:p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-foreground">Order Unavailable</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {errorMessage ?? "We could not find this order for your current table session."}
          </p>
          <div className="mt-6 flex justify-center gap-2.5">
            <Button type="button" variant="outline" onClick={() => void loadOrder(false)}>
              <RefreshCw className="mr-1.5 h-4 w-4" />
              Retry
            </Button>
            <Button asChild>
              <Link to="/order">Back to Menu</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const currentStepIdx = STATUS_INDEX[order.status];
  const isCancelled = order.status === "cancelled";

  return (
    <div className="min-h-screen bg-background px-4 pt-6 pb-12">
      <div className="mx-auto max-w-lg space-y-5">
        {/* Success Header */}
        <div className="rounded-2xl border border-border bg-card p-6 text-center shadow-xs">
          {order.restaurant.logoUrl ? (
            <img
              src={order.restaurant.logoUrl}
              alt={order.restaurant.name}
              className="mx-auto mb-3 h-14 w-14 rounded-2xl border border-border object-cover shadow-2xs"
            />
          ) : null}
          <div
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${
              isCancelled ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-emerald-600"
            }`}
          >
            {isCancelled ? (
              <XCircle className="h-8 w-8" />
            ) : (
              <CheckCircle2 className="h-8 w-8" />
            )}
          </div>
          <h1 className="mt-4 text-xl font-bold text-foreground">
            {isCancelled
              ? "Order Cancelled"
              : order.status === "served"
                ? "Enjoy Your Meal!"
                : "Order Sent to Kitchen!"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {order.restaurant.name} · {order.branch.name}
          </p>

          <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-border bg-secondary/50 px-4 py-2">
            <span className="text-xs font-medium text-muted-foreground">Order</span>
            <span className="font-mono text-sm font-bold text-foreground">{order.orderNumber}</span>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <Badge variant="secondary">
              {order.table.displayName} (#{order.table.tableNumber})
            </Badge>
            <Badge variant="outline" className="gap-1">
              <Clock className="h-3 w-3" />
              {new Date(order.placedAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </Badge>
          </div>
        </div>

        {/* Live Order Progress Tracker */}
        <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-foreground">
              <ChefHat className="h-4 w-4 text-primary" />
              Live Order Progress
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 px-2.5 text-xs text-muted-foreground"
              disabled={refreshing}
              onClick={() => void loadOrder(true)}
            >
              <RefreshCw className={`mr-1 h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>

          {isCancelled ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
              This order was cancelled by restaurant staff. Please speak with your server if you
              need assistance.
            </div>
          ) : (
            <ol className="space-y-3">
              {ORDER_STEPS.map((step, idx) => {
                const isDone = idx < currentStepIdx || order.status === "served";
                const isActive = idx === currentStepIdx && order.status !== "served";
                return (
                  <li key={step.key} className="flex items-start gap-3">
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                        isDone
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : isActive
                            ? "border-primary bg-primary text-primary-foreground ring-4 ring-primary/15"
                            : "border-border bg-secondary text-muted-foreground"
                      }`}
                    >
                      {isDone ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-semibold ${
                          isDone || isActive ? "text-foreground" : "text-muted-foreground"
                        }`}
                      >
                        {step.label}
                      </p>
                      <p className="text-xs text-muted-foreground">{step.caption}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {/* Cash Payment Info */}
        <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-sm text-blue-950">
          <div className="flex items-center gap-2 font-semibold">
            <Banknote className="h-4 w-4 text-primary" />
            {order.paymentMethod === "cash_at_table"
              ? "Cash at Table"
              : "Cash at Counter"}{" "}
            · {order.paymentStatus === "paid" ? "Paid" : "Payment Pending"}
          </div>
          <p className="mt-1 text-xs text-blue-900">
            {order.paymentStatus === "paid"
              ? "Your payment has been received by restaurant staff."
              : order.paymentMethod === "cash_at_table"
                ? "Restaurant staff will collect cash payment at your table."
                : "Please pay cash at the front counter when ready."}
          </p>
        </div>

        {/* Itemized Receipt Snapshot */}
        <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <UtensilsCrossed className="h-4 w-4 text-primary" />
            Ordered Items
          </div>

          <div className="mt-4 space-y-3">
            {order.items.map((item) => (
              <div key={item.id} className="flex justify-between gap-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-foreground">
                    {item.quantity}× {item.itemName}
                    {item.variant ? ` (${item.variant.variantName})` : ""}
                  </p>
                  {item.modifiers.length > 0 ? (
                    <p className="text-xs text-muted-foreground">
                      {item.modifiers
                        .map((m) =>
                          m.additionalPrice > 0
                            ? `${m.optionName} (+${formatCurrency(m.additionalPrice)})`
                            : m.optionName,
                        )
                        .join(", ")}
                    </p>
                  ) : null}
                  {item.specialInstructions ? (
                    <p className="text-xs text-muted-foreground italic">
                      Note: {item.specialInstructions}
                    </p>
                  ) : null}
                </div>
                <span className="shrink-0 font-semibold text-foreground">
                  {formatCurrency(item.lineTotal)}
                </span>
              </div>
            ))}
          </div>

          {order.customerNote ? (
            <div className="mt-4 rounded-xl bg-secondary/50 p-3 text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">Order Note:</span>{" "}
              {order.customerNote}
            </div>
          ) : null}

          <Separator className="my-4" />

          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between text-muted-foreground">
              <span>Subtotal</span>
              <span>{formatCurrency(order.subtotal)}</span>
            </div>
            {order.taxAmount > 0 ? (
              <div className="flex justify-between text-muted-foreground">
                <span>Tax</span>
                <span>{formatCurrency(order.taxAmount)}</span>
              </div>
            ) : null}
            {order.serviceCharge > 0 ? (
              <div className="flex justify-between text-muted-foreground">
                <span>Service Charge</span>
                <span>{formatCurrency(order.serviceCharge)}</span>
              </div>
            ) : null}
            <div className="flex justify-between pt-1 text-base font-bold text-foreground">
              <span>Total</span>
              <span>{formatCurrency(order.totalAmount)}</span>
            </div>
          </div>
        </div>

        <Button asChild variant="outline" size="lg" className="h-12 w-full rounded-xl">
          <Link to="/order">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Order More Items
          </Link>
        </Button>
      </div>
    </div>
  );
}
