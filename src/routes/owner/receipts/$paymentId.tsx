import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Printer, UtensilsCrossed } from "lucide-react";
import { DashboardLoadingSkeleton, ErrorAlert } from "@/components/shared/page-states";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useViewerSession } from "@/lib/auth/client-auth";
import { formatCurrency } from "@/lib/validation/price";
import { getDigitalReceiptFn } from "@/modules/payments/payment.functions";

export const Route = createFileRoute("/owner/receipts/$paymentId")({
  head: () => ({
    meta: [{ title: "Digital Receipt — DineFlow" }],
  }),
  component: DigitalReceiptScreen,
});

function DigitalReceiptScreen() {
  const { paymentId } = Route.useParams();
  const viewer = useViewerSession();

  const membership = viewer.data?.memberships.find(
    (m) => m.role === "owner" || m.role === "manager" || m.role === "staff",
  );
  const restaurantId = membership?.restaurantId ?? "";

  const receiptQuery = useQuery({
    queryKey: ["dineflow", "payments", "receipt", restaurantId, paymentId],
    queryFn: () => getDigitalReceiptFn({ data: { restaurantId, paymentId } }),
    enabled: Boolean(restaurantId && paymentId),
  });

  if (viewer.isLoading || receiptQuery.isLoading) {
    return <DashboardLoadingSkeleton />;
  }

  if (!receiptQuery.data || !receiptQuery.data.ok) {
    return (
      <div className="mx-auto max-w-md space-y-4 py-8">
        <ErrorAlert
          message={
            receiptQuery.data && !receiptQuery.data.ok
              ? receiptQuery.data.error.message
              : "Receipt could not be loaded."
          }
        />
        <Button asChild variant="outline">
          <Link to="/owner/payments">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Payments
          </Link>
        </Button>
      </div>
    );
  }

  const receipt = receiptQuery.data.data;

  return (
    <div className="mx-auto max-w-md space-y-4 py-4">
      {/* Screen-only toolbar */}
      <div className="flex items-center justify-between gap-2 print:hidden">
        <Button asChild variant="outline" size="sm">
          <Link to="/owner/payments">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back
          </Link>
        </Button>
        <Button type="button" size="sm" onClick={() => window.print()}>
          <Printer className="mr-1.5 h-4 w-4" />
          Print / Save PDF
        </Button>
      </div>

      {/* Printable Digital Receipt */}
      <article className="rounded-2xl border border-border bg-white p-6 text-foreground shadow-sm print:border-0 print:p-0 print:shadow-none">
        <div className="text-center">
          {receipt.restaurant.logoUrl ? (
            <img
              src={receipt.restaurant.logoUrl}
              alt={receipt.restaurant.name}
              className="mx-auto mb-2 h-12 w-12 rounded-xl object-cover"
            />
          ) : (
            <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
          )}
          <h1 className="text-lg font-bold">{receipt.restaurant.name}</h1>
          <p className="text-xs font-medium text-muted-foreground">{receipt.branch.name}</p>
          {receipt.branch.address ? (
            <p className="text-[11px] text-muted-foreground">{receipt.branch.address}</p>
          ) : null}
          {receipt.restaurant.phone ? (
            <p className="text-[11px] text-muted-foreground">Tel: {receipt.restaurant.phone}</p>
          ) : null}
        </div>

        <Separator className="my-4" />

        <div className="space-y-1 text-xs">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Receipt #</span>
            <span className="font-mono font-bold">{receipt.payment.receiptNumber}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Order #</span>
            <span className="font-mono font-semibold">{receipt.order.orderNumber}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Table</span>
            <span className="font-semibold">
              {receipt.payment.tableDisplayName} (#{receipt.payment.tableNumber})
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Date &amp; Time</span>
            <span>{new Date(receipt.payment.receivedAt).toLocaleString()}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Collected By</span>
            <span>{receipt.payment.receivedByName ?? "Staff"}</span>
          </div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-muted-foreground">Status</span>
            <StatusBadge status={receipt.payment.paymentStatus} />
          </div>
        </div>

        <Separator className="my-4" />

        {/* Snapshot Items */}
        <div className="space-y-2.5 text-xs">
          {receipt.items.map((item) => (
            <div key={item.id} className="flex justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {item.quantity}× {item.itemName}
                  {item.variantName ? ` (${item.variantName})` : ""}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  @ {formatCurrency(item.unitPrice)} each
                </p>
                {item.modifiers.length > 0 ? (
                  <p className="text-[11px] text-muted-foreground">
                    +{" "}
                    {item.modifiers
                      .map((m) =>
                        m.additionalPrice > 0
                          ? `${m.optionName} (${formatCurrency(m.additionalPrice)})`
                          : m.optionName,
                      )
                      .join(", ")}
                  </p>
                ) : null}
              </div>
              <span className="font-semibold">{formatCurrency(item.lineTotal)}</span>
            </div>
          ))}
        </div>

        <Separator className="my-4" />

        <div className="space-y-1.5 text-xs">
          <div className="flex justify-between text-muted-foreground">
            <span>Subtotal</span>
            <span>{formatCurrency(receipt.order.subtotal)}</span>
          </div>
          {receipt.order.taxAmount > 0 ? (
            <div className="flex justify-between text-muted-foreground">
              <span>Tax</span>
              <span>{formatCurrency(receipt.order.taxAmount)}</span>
            </div>
          ) : null}
          {receipt.order.serviceCharge > 0 ? (
            <div className="flex justify-between text-muted-foreground">
              <span>Service Charge</span>
              <span>{formatCurrency(receipt.order.serviceCharge)}</span>
            </div>
          ) : null}
          <div className="flex justify-between pt-1 text-sm font-bold">
            <span>Total</span>
            <span>{formatCurrency(receipt.payment.amount)}</span>
          </div>
          <Separator className="my-2" />
          <div className="flex justify-between text-muted-foreground">
            <span>
              Method (
              {receipt.payment.paymentMethod === "cash_at_table"
                ? "Cash at Table"
                : "Cash at Counter"}
              )
            </span>
            <span>{formatCurrency(receipt.payment.amountReceived)}</span>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <span>Change Returned</span>
            <span>{formatCurrency(receipt.payment.changeAmount)}</span>
          </div>
          {receipt.payment.refundedAmount > 0 ? (
            <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-800">
              <div className="flex justify-between font-semibold">
                <span>Manual Cash Refunded</span>
                <span>{formatCurrency(receipt.payment.refundedAmount)}</span>
              </div>
              {receipt.payment.refundReason ? (
                <p className="mt-0.5 text-[11px]">Reason: {receipt.payment.refundReason}</p>
              ) : null}
            </div>
          ) : null}
        </div>

        <Separator className="my-4" />

        <p className="text-center text-[11px] text-muted-foreground">
          Thank you for dining with {receipt.restaurant.name}!
        </p>
      </article>
    </div>
  );
}
