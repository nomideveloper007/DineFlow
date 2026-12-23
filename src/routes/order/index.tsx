import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  Clock,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CartDrawer } from "@/components/customer/cart-drawer";
import { CheckoutDialog } from "@/components/customer/checkout-dialog";
import { ItemCustomizationDialog } from "@/components/customer/item-customization-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/validation/price";
import type {
  CartLineItem,
  CustomerMenuItemView,
  CustomerMenuPayload,
  OrderConfirmationView,
} from "@/modules/orders/order.types";
import { useGuestCart } from "@/modules/orders/use-guest-cart";
import type { OrderPaymentMethod } from "@/types/domain";

export const Route = createFileRoute("/order/")({
  head: () => ({
    meta: [{ title: "Digital Menu — DineFlow" }],
  }),
  component: CustomerMenuScreen,
});

const DIETARY_SHORT: Record<string, string> = {
  vegetarian: "Veg",
  vegan: "Vegan",
  spicy: "Spicy",
  gluten_free: "GF",
  contains_nuts: "Nuts",
};

function CustomerMenuScreen() {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [menuData, setMenuData] = useState<CustomerMenuPayload | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategoryId, setActiveCategoryId] = useState<string>("all");

  const [customizingItem, setCustomizingItem] = useState<CustomerMenuItemView | null>(null);
  const [editingCartItem, setEditingCartItem] = useState<CartLineItem | null>(null);
  const [itemDialogOpen, setItemDialogOpen] = useState(false);

  const [cartOpen, setCartOpen] = useState(false);
  const [validatingCart, setValidatingCart] = useState(false);
  const [cartValidationMessage, setCartValidationMessage] = useState<string | null>(null);

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const [recentOrders, setRecentOrders] = useState<OrderConfirmationView[]>([]);

  const session = menuData?.session ?? null;

  const cart = useGuestCart(
    session?.sessionId ?? null,
    session?.restaurant.taxRatePercent ?? 0,
    session?.restaurant.serviceChargePercent ?? 0,
  );

  const loadMenu = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);

    try {
      const [menuRes, ordersRes] = await Promise.all([
        fetch("/api/guest/menu", { method: "GET", credentials: "same-origin" }),
        fetch("/api/guest/orders", { method: "GET", credentials: "same-origin" }),
      ]);

      const menuPayload = (await menuRes.json()) as
        | { ok: true; data: CustomerMenuPayload }
        | { ok: false; error: { message: string } };

      if (!menuPayload.ok) {
        setErrorMessage(menuPayload.error.message);
        setMenuData(null);
        return;
      }

      setMenuData(menuPayload.data);

      if (ordersRes.ok) {
        const ordersPayload = (await ordersRes.json()) as
          | { ok: true; data: OrderConfirmationView[] }
          | { ok: false };
        if (ordersPayload.ok) {
          setRecentOrders(ordersPayload.data);
        }
      }
    } catch {
      setErrorMessage("Unable to load the menu right now. Please check your connection.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMenu();
  }, [loadMenu]);

  const filteredItems = useMemo(() => {
    if (!menuData) return [];
    const q = searchQuery.trim().toLowerCase();
    return menuData.items.filter((item) => {
      if (activeCategoryId !== "all" && item.categoryId !== activeCategoryId) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.shortDescription?.toLowerCase().includes(q) ?? false) ||
        (item.description?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [menuData, searchQuery, activeCategoryId]);

  const totalQuantityByItemId = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of cart.items) {
      map.set(line.menuItemId, (map.get(line.menuItemId) ?? 0) + line.quantity);
    }
    return map;
  }, [cart.items]);

  const itemsByCategory = useMemo(() => {
    if (!menuData) return [];
    const grouped = new Map<string, CustomerMenuItemView[]>();
    for (const item of filteredItems) {
      const list = grouped.get(item.categoryId) ?? [];
      list.push(item);
      grouped.set(item.categoryId, list);
    }

    return menuData.categories
      .filter((cat) => grouped.has(cat.id))
      .map((cat) => ({
        category: cat,
        items: grouped.get(cat.id) ?? [],
      }));
  }, [menuData, filteredItems]);

  const handleOpenItem = (item: CustomerMenuItemView) => {
    setEditingCartItem(null);
    setCustomizingItem(item);
    setItemDialogOpen(true);
  };

  const handleEditCartItem = (cartItem: CartLineItem) => {
    const liveItem = menuData?.items.find((i) => i.id === cartItem.menuItemId);
    if (!liveItem) {
      toast.error("This item is no longer available on the menu.");
      return;
    }
    setCartOpen(false);
    setEditingCartItem(cartItem);
    setCustomizingItem(liveItem);
    setItemDialogOpen(true);
  };

  const handleSaveCartItem = (line: CartLineItem, editingCartItemId?: string) => {
    setCartValidationMessage(null);
    if (editingCartItemId) {
      cart.updateItem(editingCartItemId, line);
      toast.success(`Updated ${line.itemName}`);
    } else {
      cart.addItem(line);
      toast.success(`Added ${line.itemName} to cart`);
    }
  };

  const handleProceedToCheckout = async () => {
    if (cart.items.length === 0) return;
    setValidatingCart(true);
    setCartValidationMessage(null);

    try {
      const res = await fetch("/api/guest/cart-validate", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.items.map((line) => ({
            cartItemId: line.cartItemId,
            menuItemId: line.menuItemId,
            variantId: line.variantId,
            modifierOptionIds: line.modifiers.map((m) => m.modifierOptionId),
            quantity: line.quantity,
            specialInstructions: line.specialInstructions,
            expectedUnitPrice: line.unitPrice,
          })),
        }),
      });

      const payload = (await res.json()) as
        | { ok: true; data: { valid: boolean; issues: { message: string }[] } }
        | { ok: false; error: { message: string } };

      if (!payload.ok) {
        setCartValidationMessage(payload.error.message);
        return;
      }

      if (!payload.data.valid) {
        setCartValidationMessage(
          payload.data.issues[0]?.message ??
            "Some items in your cart changed. Please review your cart.",
        );
        void loadMenu();
        return;
      }

      setCartOpen(false);
      setCheckoutError(null);
      setCheckoutOpen(true);
    } catch {
      setCartValidationMessage("Unable to verify cart availability. Please try again.");
    } finally {
      setValidatingCart(false);
    }
  };

  const handlePlaceOrder = async (formValues: {
    paymentMethod: OrderPaymentMethod;
    customerNote: string;
    confirmedCashPayment: boolean;
  }) => {
    if (submittingOrder || cart.items.length === 0) return;
    setSubmittingOrder(true);
    setCheckoutError(null);

    try {
      const res = await fetch("/api/guest/orders", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: cart.idempotencyKey,
          paymentMethod: formValues.paymentMethod,
          customerNote: formValues.customerNote,
          confirmedCashPayment: formValues.confirmedCashPayment,
          items: cart.items.map((line) => ({
            cartItemId: line.cartItemId,
            menuItemId: line.menuItemId,
            variantId: line.variantId,
            modifierOptionIds: line.modifiers.map((m) => m.modifierOptionId),
            quantity: line.quantity,
            specialInstructions: line.specialInstructions,
            expectedUnitPrice: line.unitPrice,
          })),
        }),
      });

      const payload = (await res.json()) as
        | { ok: true; data: OrderConfirmationView }
        | { ok: false; error: { message: string } };

      if (!payload.ok) {
        setCheckoutError(payload.error.message);
        return;
      }

      cart.clearCart();
      setCheckoutOpen(false);
      toast.success(`Order ${payload.data.orderNumber} placed!`);
      await navigate({
        to: "/order/$orderId",
        params: { orderId: payload.data.id },
      });
    } catch {
      setCheckoutError(
        "Network interruption while placing your order. Please tap Place Order again to safely retry.",
      );
    } finally {
      setSubmittingOrder(false);
    }
  };

  // Loading Skeleton
  if (loading) {
    return (
      <div className="min-h-screen bg-background px-4 py-6">
        <div className="mx-auto max-w-3xl space-y-5">
          <div className="flex items-center gap-3">
            <Skeleton className="h-12 w-12 rounded-xl" />
            <div className="space-y-2">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-3.5 w-32" />
            </div>
          </div>
          <Skeleton className="h-10 w-full rounded-xl" />
          <div className="flex gap-2">
            <Skeleton className="h-8 w-20 rounded-full" />
            <Skeleton className="h-8 w-24 rounded-full" />
            <Skeleton className="h-8 w-20 rounded-full" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Skeleton className="h-36 rounded-2xl" />
            <Skeleton className="h-36 rounded-2xl" />
            <Skeleton className="h-36 rounded-2xl" />
            <Skeleton className="h-36 rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  // Session Error / Recovery Screen
  if (errorMessage || !menuData || !session) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-sm sm:p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-foreground">Table Session Required</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {errorMessage ??
              "Please scan your table QR code to verify your check-in and browse the menu."}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            <Button type="button" variant="outline" onClick={() => void loadMenu()}>
              <RefreshCw className="mr-1.5 h-4 w-4" />
              Retry
            </Button>
            <Button asChild>
              <Link to="/">Back to Home</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-28">
      {/* Top Restaurant & Table Header */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-xs">
        <div className="mx-auto max-w-3xl px-4 py-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              {session.restaurant.logoUrl ? (
                <img
                  src={session.restaurant.logoUrl}
                  alt={session.restaurant.name}
                  className="h-11 w-11 shrink-0 rounded-xl border border-border object-cover"
                />
              ) : (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-2xs">
                  <UtensilsCrossed className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0">
                <h1 className="truncate text-base font-bold text-foreground sm:text-lg">
                  {session.restaurant.name}
                </h1>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="truncate">{session.branch.name}</span>
                  <span>·</span>
                  <Badge
                    variant="secondary"
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Table #{session.table.tableNumber}
                  </Badge>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {recentOrders.length > 0 ? (
                <Button asChild variant="outline" size="sm" className="h-9 px-2.5 text-xs">
                  <Link to="/order/$orderId" params={{ orderId: recentOrders[0]!.id }}>
                    <Receipt className="mr-1.5 h-3.5 w-3.5 text-primary" />
                    Last Order
                  </Link>
                </Button>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="relative h-9 px-3"
                onClick={() => setCartOpen(true)}
                aria-label="Open cart"
              >
                <ShoppingBag className="h-4 w-4 text-primary" />
                {cart.totalQuantity > 0 ? (
                  <span className="ml-1.5 rounded-full bg-primary px-1.5 py-0.5 text-[11px] leading-none font-bold text-primary-foreground">
                    {cart.totalQuantity}
                  </span>
                ) : null}
              </Button>
            </div>
          </div>

          {/* Search Bar */}
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search dishes, drinks, or ingredients..."
              className="h-10 rounded-xl bg-secondary/50 pr-9 pl-10 text-sm"
            />
            {searchQuery ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery("")}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          {/* Category Pills (native swipeable, hidden scrollbar) */}
          {menuData.categories.length > 0 ? (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                onClick={() => setActiveCategoryId("all")}
                className={`min-h-8 shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all active:scale-95 ${
                  activeCategoryId === "all"
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "bg-secondary/80 text-muted-foreground hover:text-foreground"
                }`}
              >
                All
              </button>
              {menuData.categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategoryId(cat.id)}
                  className={`min-h-8 shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all active:scale-95 ${
                    activeCategoryId === cat.id
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "bg-secondary/80 text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </header>

      {/* Menu Content */}
      <main className="mx-auto max-w-3xl px-4 py-6">
          {/* Welcome Hero Banner (only when browsing All without search) */}
          {activeCategoryId === "all" && !searchQuery.trim() ? (
            <div className="mb-6 rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50/80 via-white to-slate-50 p-4 shadow-2xs sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/80">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Table #{session.table.tableNumber} Verified
                  </span>
                  <h2 className="mt-2 text-base font-bold text-foreground sm:text-lg">
                    Welcome to {session.restaurant.name}
                  </h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    Tap any dish to customize sizes, spice level, or add-ons and send your order
                    straight to the kitchen.
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          {/* Menu Content */}
          {itemsByCategory.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center">
            <UtensilsCrossed className="mx-auto h-8 w-8 text-muted-foreground/50" />
            <h2 className="mt-3 text-base font-semibold text-foreground">No menu items found</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {searchQuery
                ? "Try clearing your search or switching categories."
                : "This branch currently has no available items."}
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {itemsByCategory.map(({ category, items }) => (
              <section key={category.id} className="space-y-3.5">
                <div>
                  <h2 className="text-lg font-bold tracking-tight text-foreground">
                    {category.name}
                  </h2>
                  {category.description ? (
                    <p className="text-xs text-muted-foreground">{category.description}</p>
                  ) : null}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {items.map((item) => {
                    const inCartQty = totalQuantityByItemId.get(item.id) ?? 0;
                    const isCustomizable =
                      item.variants.length > 0 || item.modifierGroups.length > 0;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleOpenItem(item)}
                        className={`group flex items-stretch overflow-hidden rounded-2xl border bg-card text-left shadow-2xs transition-all hover:border-primary/40 hover:shadow-sm active:scale-[0.985] ${
                          inCartQty > 0 ? "border-primary/40 ring-1 ring-primary/15" : "border-border"
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 flex-col justify-between p-3.5">
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="line-clamp-2 text-[15px] leading-snug font-semibold text-foreground group-hover:text-primary">
                                {item.name}
                              </h3>
                              {inCartQty > 0 ? (
                                <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-primary-foreground">
                                  {inCartQty}×
                                </span>
                              ) : null}
                            </div>
                            {item.shortDescription || item.description ? (
                              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                                {item.shortDescription ?? item.description}
                              </p>
                            ) : null}

                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                                <Clock className="h-3 w-3" />
                                {item.preparationTimeMinutes}m
                              </span>
                              {isCustomizable ? (
                                <span className="inline-flex items-center gap-0.5 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                                  <SlidersHorizontal className="h-2.5 w-2.5" />
                                  Options
                                </span>
                              ) : null}
                              {item.dietaryLabels.map((lbl) => (
                                <Badge
                                  key={lbl}
                                  variant="secondary"
                                  className="px-1.5 py-0 text-[10px] font-medium"
                                >
                                  {DIETARY_SHORT[lbl] ?? lbl}
                                </Badge>
                              ))}
                            </div>
                          </div>

                          <div className="mt-3 flex items-center justify-between">
                            <span className="text-sm font-bold text-foreground">
                              {item.pricingMode === "variant" ? "From " : ""}
                              {formatCurrency(item.displayPrice)}
                            </span>
                            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                              <Plus className="h-4 w-4" />
                            </span>
                          </div>
                        </div>

                        {item.imageUrl ? (
                          <div className="w-28 shrink-0 p-2 pl-0 sm:w-32">
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              loading="lazy"
                              className="h-full min-h-28 w-full rounded-xl object-cover"
                            />
                          </div>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>

      {/* Sticky Bottom Cart Bar (safe-area aware for mobile browsers) */}
      {cart.totalQuantity > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 px-3.5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-lg backdrop-blur-xs">
          <div className="mx-auto max-w-3xl">
            <Button
              type="button"
              size="lg"
              className="flex h-12 w-full items-center justify-between rounded-2xl px-4 shadow-sm"
              onClick={() => setCartOpen(true)}
            >
              <span className="flex items-center gap-2.5">
                <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-white/20 px-1.5 text-xs font-bold">
                  {cart.totalQuantity}
                </span>
                <span className="font-semibold">View Table Cart</span>
              </span>
              <span className="font-bold">{formatCurrency(cart.pricing.totalAmount)}</span>
            </Button>
          </div>
        </div>
      ) : null}

      {/* Item Customization Modal */}
      <ItemCustomizationDialog
        open={itemDialogOpen}
        onOpenChange={setItemDialogOpen}
        item={customizingItem}
        editingCartItem={editingCartItem}
        onSave={handleSaveCartItem}
      />

      {/* Cart Drawer */}
      <CartDrawer
        open={cartOpen}
        onOpenChange={setCartOpen}
        restaurantName={session.restaurant.name}
        tableNumber={session.table.tableNumber}
        items={cart.items}
        pricing={cart.pricing}
        validating={validatingCart}
        validationMessage={cartValidationMessage}
        onUpdateQuantity={cart.updateQuantity}
        onRemoveItem={cart.removeItem}
        onEditItem={handleEditCartItem}
        onProceedToCheckout={() => void handleProceedToCheckout()}
      />

      {/* Checkout Dialog */}
      <CheckoutDialog
        open={checkoutOpen}
        onOpenChange={setCheckoutOpen}
        session={session}
        items={cart.items}
        pricing={cart.pricing}
        submitting={submittingOrder}
        errorMessage={checkoutError}
        onSubmitOrder={(vals) => void handlePlaceOrder(vals)}
      />
    </div>
  );
}
