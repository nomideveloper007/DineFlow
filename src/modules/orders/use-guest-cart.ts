import { useCallback, useEffect, useMemo, useState } from "react";
import { centsToNumericPrice } from "@/lib/validation/price";
import { calculateItemPricingCents, calculateOrderTotals } from "@/modules/orders/order-pricing";
import type {
  CartLineItem,
  CartModifierSelection,
  CustomerMenuItemView,
  OrderPricingSummary,
} from "@/modules/orders/order.types";

const CART_STORAGE_PREFIX = "dineflow_guest_cart_v1:";

function generateClientId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
}

export function generateIdempotencyKey(): string {
  const raw = generateClientId().replace(/[^a-zA-Z0-9_-]/g, "");
  return `df_ord_${raw}_${Date.now().toString(36)}`.slice(0, 64);
}

interface StoredCartState {
  sessionId: string;
  items: CartLineItem[];
  idempotencyKey: string;
}

function readStoredCart(sessionId: string): StoredCartState {
  if (typeof window === "undefined") {
    return { sessionId, items: [], idempotencyKey: generateIdempotencyKey() };
  }
  try {
    const raw = window.localStorage.getItem(`${CART_STORAGE_PREFIX}${sessionId}`);
    if (!raw) {
      return { sessionId, items: [], idempotencyKey: generateIdempotencyKey() };
    }
    const parsed = JSON.parse(raw) as Partial<StoredCartState>;
    if (parsed.sessionId !== sessionId || !Array.isArray(parsed.items)) {
      return { sessionId, items: [], idempotencyKey: generateIdempotencyKey() };
    }
    return {
      sessionId,
      items: parsed.items,
      idempotencyKey:
        typeof parsed.idempotencyKey === "string" && parsed.idempotencyKey.length >= 16
          ? parsed.idempotencyKey
          : generateIdempotencyKey(),
    };
  } catch {
    return { sessionId, items: [], idempotencyKey: generateIdempotencyKey() };
  }
}

export function buildCartLineItem(input: {
  cartItemId?: string | undefined;
  item: CustomerMenuItemView;
  variantId: string | null;
  selectedModifierOptionIds: string[];
  quantity: number;
  specialInstructions: string | null;
}): CartLineItem {
  const selectedVariant =
    input.item.pricingMode === "variant"
      ? (input.item.variants.find((v) => v.id === input.variantId) ?? null)
      : null;

  const baseUnitPrice = selectedVariant ? selectedVariant.price : input.item.basePrice;
  const selectedSet = new Set(input.selectedModifierOptionIds);
  const modifiers: CartModifierSelection[] = [];
  let modifierUnitTotalCents = 0;

  for (const group of input.item.modifierGroups) {
    for (const opt of group.options) {
      if (selectedSet.has(opt.id)) {
        modifiers.push({
          modifierGroupId: group.id,
          modifierOptionId: opt.id,
          groupName: group.name,
          optionName: opt.name,
          additionalPrice: opt.additionalPrice,
        });
        modifierUnitTotalCents += Math.round(opt.additionalPrice * 100);
      }
    }
  }

  const pricing = calculateItemPricingCents({
    baseUnitPrice,
    modifierUnitTotalCents,
    quantity: input.quantity,
  });

  return {
    cartItemId: input.cartItemId ?? generateClientId(),
    menuItemId: input.item.id,
    itemName: input.item.name,
    imageUrl: input.item.imageUrl,
    pricingMode: input.item.pricingMode,
    quantity: input.quantity,
    variantId: selectedVariant?.id ?? null,
    variantName: selectedVariant?.name ?? null,
    baseUnitPrice: centsToNumericPrice(pricing.baseUnitPriceCents),
    modifiers,
    modifierUnitTotal: centsToNumericPrice(pricing.modifierUnitTotalCents),
    unitPrice: centsToNumericPrice(pricing.unitPriceCents),
    lineTotal: centsToNumericPrice(pricing.lineTotalCents),
    specialInstructions: input.specialInstructions?.trim() || null,
  };
}

export function useGuestCart(
  sessionId: string | null,
  taxRatePercent = 0,
  serviceChargePercent = 0,
) {
  const [state, setState] = useState<StoredCartState>(() =>
    sessionId
      ? readStoredCart(sessionId)
      : { sessionId: "", items: [], idempotencyKey: generateIdempotencyKey() },
  );

  useEffect(() => {
    if (!sessionId) return;
    setState(readStoredCart(sessionId));
  }, [sessionId]);

  const persist = useCallback(
    (next: StoredCartState) => {
      setState(next);
      if (typeof window !== "undefined" && sessionId) {
        try {
          window.localStorage.setItem(`${CART_STORAGE_PREFIX}${sessionId}`, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
      }
    },
    [sessionId],
  );

  const addItem = useCallback(
    (line: CartLineItem) => {
      const nextItems = [...state.items, line];
      persist({ ...state, items: nextItems });
    },
    [persist, state],
  );

  const updateItem = useCallback(
    (cartItemId: string, updatedLine: CartLineItem) => {
      const nextItems = state.items.map((item) =>
        item.cartItemId === cartItemId ? { ...updatedLine, cartItemId } : item,
      );
      persist({ ...state, items: nextItems });
    },
    [persist, state],
  );

  const updateQuantity = useCallback(
    (cartItemId: string, quantity: number) => {
      if (quantity <= 0) {
        const nextItems = state.items.filter((i) => i.cartItemId !== cartItemId);
        persist({ ...state, items: nextItems });
        return;
      }
      const clamped = Math.min(50, Math.max(1, Math.floor(quantity)));
      const nextItems = state.items.map((item) => {
        if (item.cartItemId !== cartItemId) return item;
        const unitCents = Math.round(item.unitPrice * 100);
        return {
          ...item,
          quantity: clamped,
          lineTotal: centsToNumericPrice(unitCents * clamped),
        };
      });
      persist({ ...state, items: nextItems });
    },
    [persist, state],
  );

  const removeItem = useCallback(
    (cartItemId: string) => {
      const nextItems = state.items.filter((i) => i.cartItemId !== cartItemId);
      persist({ ...state, items: nextItems });
    },
    [persist, state],
  );

  const clearCart = useCallback(() => {
    persist({
      sessionId: sessionId ?? "",
      items: [],
      idempotencyKey: generateIdempotencyKey(),
    });
  }, [persist, sessionId]);

  const pricing: OrderPricingSummary = useMemo(() => {
    const lineTotalCentsList = state.items.map((i) => Math.round(i.lineTotal * 100));
    return calculateOrderTotals({
      lineTotalCentsList,
      taxRatePercent,
      serviceChargePercent,
    });
  }, [state.items, taxRatePercent, serviceChargePercent]);

  const totalQuantity = useMemo(
    () => state.items.reduce((sum, item) => sum + item.quantity, 0),
    [state.items],
  );

  return {
    items: state.items,
    idempotencyKey: state.idempotencyKey,
    totalQuantity,
    pricing,
    addItem,
    updateItem,
    updateQuantity,
    removeItem,
    clearCart,
  };
}
