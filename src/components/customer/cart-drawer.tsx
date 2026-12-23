import { Edit2, Loader2, Minus, Plus, ShoppingBag, Trash2, UtensilsCrossed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { formatCurrency } from "@/lib/validation/price";
import type { CartLineItem, OrderPricingSummary } from "@/modules/orders/order.types";

interface CartDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restaurantName?: string | undefined;
  tableNumber?: string | undefined;
  items: CartLineItem[];
  pricing: OrderPricingSummary;
  validating: boolean;
  validationMessage: string | null;
  onUpdateQuantity: (cartItemId: string, quantity: number) => void;
  onRemoveItem: (cartItemId: string) => void;
  onEditItem: (cartItem: CartLineItem) => void;
  onProceedToCheckout: () => void;
}

export function CartDrawer({
  open,
  onOpenChange,
  restaurantName,
  tableNumber,
  items,
  pricing,
  validating,
  validationMessage,
  onUpdateQuantity,
  onRemoveItem,
  onEditItem,
  onProceedToCheckout,
}: CartDrawerProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b border-border px-5 py-4 text-left">
          <SheetTitle className="flex items-center gap-2 text-base font-bold">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <ShoppingBag className="h-4 w-4" />
            </span>
            Your Table Cart
          </SheetTitle>
          <SheetDescription className="text-xs">
            {restaurantName ? `${restaurantName}` : "Your order"}
            {tableNumber ? ` · Table #${tableNumber}` : ""}
          </SheetDescription>
        </SheetHeader>

        {validationMessage ? (
          <div className="mx-5 mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            {validationMessage}
          </div>
        ) : null}

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-secondary text-muted-foreground">
                <ShoppingBag className="h-7 w-7" />
              </div>
              <p className="mt-4 text-base font-bold text-foreground">Your cart is empty</p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
                Explore the menu and tap any dish to customize and add it to your table order.
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-5 rounded-xl"
                onClick={() => onOpenChange(false)}
              >
                Browse Menu
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((line) => (
                <div
                  key={line.cartItemId}
                  className="rounded-2xl border border-border bg-card p-3.5 shadow-2xs"
                >
                  <div className="flex items-start gap-3">
                    {line.imageUrl ? (
                      <img
                        src={line.imageUrl}
                        alt={line.itemName}
                        className="h-14 w-14 shrink-0 rounded-xl object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
                        <UtensilsCrossed className="h-5 w-5 opacity-50" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm leading-snug font-semibold text-foreground">
                          {line.itemName}
                        </p>
                        <span className="shrink-0 text-sm font-bold text-foreground">
                          {formatCurrency(line.lineTotal)}
                        </span>
                      </div>

                      {line.variantName ? (
                        <p className="mt-0.5 text-xs font-medium text-primary">
                          {line.variantName}
                        </p>
                      ) : null}

                      {line.modifiers.length > 0 ? (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {line.modifiers
                            .map((m) =>
                              m.additionalPrice > 0
                                ? `${m.optionName} (+${formatCurrency(m.additionalPrice)})`
                                : m.optionName,
                            )
                            .join(", ")}
                        </p>
                      ) : null}

                      {line.specialInstructions ? (
                        <p className="mt-1.5 rounded-lg bg-secondary/60 px-2.5 py-1 text-[11px] text-muted-foreground italic">
                          &ldquo;{line.specialInstructions}&rdquo;
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-2.5">
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-8 w-8 rounded-full"
                        aria-label={`Decrease quantity for ${line.itemName}`}
                        onClick={() => onUpdateQuantity(line.cartItemId, line.quantity - 1)}
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </Button>
                      <span className="min-w-5 text-center text-sm font-bold">
                        {line.quantity}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="h-8 w-8 rounded-full"
                        disabled={line.quantity >= 50}
                        aria-label={`Increase quantity for ${line.itemName}`}
                        onClick={() => onUpdateQuantity(line.cartItemId, line.quantity + 1)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2.5 text-xs text-muted-foreground"
                        onClick={() => onEditItem(line)}
                      >
                        <Edit2 className="mr-1 h-3 w-3" />
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2.5 text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                        onClick={() => onRemoveItem(line.cartItemId)}
                      >
                        <Trash2 className="mr-1 h-3 w-3" />
                        Remove
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {items.length > 0 ? (
          <SheetFooter className="shrink-0 flex-col gap-3 border-t border-border bg-card px-5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:flex-col">
            <div className="w-full space-y-1.5 text-sm">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Subtotal</span>
                <span>{formatCurrency(pricing.subtotal)}</span>
              </div>
              {pricing.taxAmount > 0 ? (
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Tax ({pricing.taxRatePercent}%)</span>
                  <span>{formatCurrency(pricing.taxAmount)}</span>
                </div>
              ) : null}
              {pricing.serviceCharge > 0 ? (
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Service Charge ({pricing.serviceChargePercent}%)</span>
                  <span>{formatCurrency(pricing.serviceCharge)}</span>
                </div>
              ) : null}
              <Separator className="my-1.5" />
              <div className="flex justify-between text-base font-bold text-foreground">
                <span>Total</span>
                <span>{formatCurrency(pricing.totalAmount)}</span>
              </div>
            </div>

            <Button
              type="button"
              size="lg"
              className="h-12 w-full rounded-xl font-semibold"
              disabled={validating}
              onClick={onProceedToCheckout}
            >
              {validating ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Checking Availability…
                </>
              ) : (
                `Continue to Checkout · ${formatCurrency(pricing.totalAmount)}`
              )}
            </Button>
          </SheetFooter>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
