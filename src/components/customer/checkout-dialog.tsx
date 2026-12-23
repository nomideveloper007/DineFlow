import { Banknote, Check, CheckCircle2, Loader2, ShieldCheck, Store } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency } from "@/lib/validation/price";
import type { PublicGuestSessionView } from "@/modules/guest-sessions/guest-session.types";
import type { CartLineItem, OrderPricingSummary } from "@/modules/orders/order.types";
import type { OrderPaymentMethod } from "@/types/domain";

interface CheckoutDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: PublicGuestSessionView;
  items: CartLineItem[];
  pricing: OrderPricingSummary;
  submitting: boolean;
  errorMessage: string | null;
  onSubmitOrder: (payload: {
    paymentMethod: OrderPaymentMethod;
    customerNote: string;
    confirmedCashPayment: boolean;
  }) => void;
}

export function CheckoutDialog({
  open,
  onOpenChange,
  session,
  items,
  pricing,
  submitting,
  errorMessage,
  onSubmitOrder,
}: CheckoutDialogProps) {
  const [paymentMethod, setPaymentMethod] = useState<OrderPaymentMethod>("cash_at_table");
  const [customerNote, setCustomerNote] = useState("");
  const [confirmedCashPayment, setConfirmedCashPayment] = useState(false);

  const handleConfirm = () => {
    if (!confirmedCashPayment || submitting) return;
    onSubmitOrder({
      paymentMethod,
      customerNote,
      confirmedCashPayment,
    });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => (!submitting ? onOpenChange(next) : undefined)}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 max-sm:top-auto max-sm:right-0 max-sm:bottom-0 max-sm:left-0 max-sm:max-w-full max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-t-2xl max-sm:rounded-b-none sm:max-w-lg">
        <DialogHeader className="border-b border-border px-5 py-4 text-left">
          <DialogTitle className="text-lg font-bold">Checkout &amp; Payment</DialogTitle>
          <DialogDescription className="text-xs">
            {session.restaurant.name} · {session.branch.name} · Table #{session.table.tableNumber}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {/* Items Summary */}
          <div className="rounded-2xl border border-border bg-secondary/30 p-4">
            <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              Order Summary ({items.reduce((s, i) => s + i.quantity, 0)} items)
            </p>
            <div className="mt-2.5 space-y-2.5">
              {items.map((line) => (
                <div key={line.cartItemId} className="flex justify-between gap-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-foreground">
                      {line.quantity}× {line.itemName}
                      {line.variantName ? ` (${line.variantName})` : ""}
                    </p>
                    {line.modifiers.length > 0 ? (
                      <p className="text-xs text-muted-foreground">
                        {line.modifiers.map((m) => m.optionName).join(", ")}
                      </p>
                    ) : null}
                    {line.specialInstructions ? (
                      <p className="text-xs text-muted-foreground italic">
                        Note: {line.specialInstructions}
                      </p>
                    ) : null}
                  </div>
                  <span className="shrink-0 font-semibold text-foreground">
                    {formatCurrency(line.lineTotal)}
                  </span>
                </div>
              ))}
            </div>

            <Separator className="my-3" />

            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span>{formatCurrency(pricing.subtotal)}</span>
              </div>
              {pricing.taxAmount > 0 ? (
                <div className="flex justify-between text-muted-foreground">
                  <span>Tax ({pricing.taxRatePercent}%)</span>
                  <span>{formatCurrency(pricing.taxAmount)}</span>
                </div>
              ) : null}
              {pricing.serviceCharge > 0 ? (
                <div className="flex justify-between text-muted-foreground">
                  <span>Service Charge ({pricing.serviceChargePercent}%)</span>
                  <span>{formatCurrency(pricing.serviceCharge)}</span>
                </div>
              ) : null}
              <div className="flex justify-between pt-1.5 text-base font-bold text-foreground">
                <span>Total Payable</span>
                <span>{formatCurrency(pricing.totalAmount)}</span>
              </div>
            </div>
          </div>

          {/* Payment Method Cards */}
          <div className="space-y-2.5">
            <Label className="text-sm font-semibold">Select Payment Method</Label>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setPaymentMethod("cash_at_table")}
                aria-pressed={paymentMethod === "cash_at_table"}
                className={`relative flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-all active:scale-[0.99] ${
                  paymentMethod === "cash_at_table"
                    ? "border-primary bg-primary/5 ring-1 ring-primary/25"
                    : "border-border bg-card hover:bg-secondary/40"
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    paymentMethod === "cash_at_table"
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary text-muted-foreground"
                  }`}
                >
                  <Banknote className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1 pr-5">
                  <p className="text-sm font-semibold text-foreground">Cash at Table</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Pay your server directly at Table #{session.table.tableNumber}
                  </p>
                </div>
                {paymentMethod === "cash_at_table" ? (
                  <span className="absolute top-3 right-3 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Check className="h-3 w-3" />
                  </span>
                ) : null}
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod("cash_at_counter")}
                aria-pressed={paymentMethod === "cash_at_counter"}
                className={`relative flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-all active:scale-[0.99] ${
                  paymentMethod === "cash_at_counter"
                    ? "border-primary bg-primary/5 ring-1 ring-primary/25"
                    : "border-border bg-card hover:bg-secondary/40"
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    paymentMethod === "cash_at_counter"
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary text-muted-foreground"
                  }`}
                >
                  <Store className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1 pr-5">
                  <p className="text-sm font-semibold text-foreground">Cash at Counter</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Pay the cashier at the front counter
                  </p>
                </div>
                {paymentMethod === "cash_at_counter" ? (
                  <span className="absolute top-3 right-3 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Check className="h-3 w-3" />
                  </span>
                ) : null}
              </button>
            </div>
          </div>

          {/* Customer Note */}
          <div className="space-y-2">
            <Label htmlFor="checkout-order-note" className="text-sm font-semibold">
              Order Note for Kitchen / Staff (Optional)
            </Label>
            <Textarea
              id="checkout-order-note"
              value={customerNote}
              onChange={(e) => setCustomerNote(e.target.value)}
              maxLength={500}
              rows={2}
              placeholder="Any general request for your table..."
              className="rounded-xl"
            />
          </div>

          {/* Explicit Cash Confirmation */}
          <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-3.5">
            <div className="flex items-start gap-3">
              <Checkbox
                id="confirm-cash-payment"
                checked={confirmedCashPayment}
                onCheckedChange={(checked) => setConfirmedCashPayment(checked === true)}
                className="mt-0.5"
              />
              <Label
                htmlFor="confirm-cash-payment"
                className="cursor-pointer text-xs leading-relaxed font-normal text-blue-950"
              >
                I confirm my order and understand that{" "}
                <strong>cash payment will be handled by restaurant staff</strong>.
              </Label>
            </div>
          </div>

          {errorMessage ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              {errorMessage}
            </div>
          ) : null}
        </div>

        <DialogFooter className="shrink-0 flex-col gap-2 border-t border-border bg-card px-5 pt-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Verified Table #{session.table.tableNumber}
          </div>
          <Button
            type="button"
            size="lg"
            className="h-12 w-full rounded-xl font-semibold sm:w-auto"
            disabled={!confirmedCashPayment || submitting}
            onClick={handleConfirm}
          >
            {submitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Placing Order…
              </>
            ) : (
              <>
                <CheckCircle2 className="mr-2 h-4 w-4" />
                Place Order · {formatCurrency(pricing.totalAmount)}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
