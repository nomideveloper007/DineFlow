import { randomBytes } from "node:crypto";
import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/lib/errors/app-error";
import { enforceRateLimit, getClientIdentifier } from "@/lib/security/rate-limit.server";
import { parseWithSchema } from "@/lib/validation/parse";
import { centsToNumericPrice } from "@/lib/validation/price";
import type { GuestSessionRepository } from "@/modules/guest-sessions/guest-session.repository.server";
import {
  getActiveGuestSessionContext,
  toPublicGuestSessionView,
} from "@/modules/guest-sessions/guest-session.service.server";
import type { GuestSessionContext } from "@/modules/guest-sessions/guest-session.types";
import {
  calculateItemPricingCents,
  calculateOrderTotals,
  validateModifierSelections,
} from "./order-pricing";
import {
  supabaseOrderRepository,
  type CreateOrderAtomicInput,
  type OrderRepository,
} from "./order.repository.server";
import {
  createGuestOrderSchema,
  orderIdParamSchema,
  validateCartRequestSchema,
} from "./order.schema";
import type {
  CartValidationIssue,
  CustomerMenuPayload,
  OrderConfirmationView,
  OrderPricingSummary,
} from "./order.types";

export interface OrderServiceDeps {
  sessionRepo?: GuestSessionRepository | undefined;
  orderRepo?: OrderRepository | undefined;
  now?: (() => Date) | undefined;
}

function generateOrderNumber(now: Date): string {
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  const suffix = randomBytes(3).toString("hex").toUpperCase();
  return `DF-${yyyy}${mm}${dd}-${suffix}`;
}

/**
 * Authorizes a guest session for menu browsing and order placement.
 * Verifies session status, expiry, restaurant/branch active & ordering flags, and table status.
 */
export async function requireAuthorizedOrderingSession(
  request: Request | null | undefined,
  deps: Pick<OrderServiceDeps, "sessionRepo" | "now"> = {},
): Promise<GuestSessionContext> {
  const session = await getActiveGuestSessionContext(request, {
    sessionRepo: deps.sessionRepo,
    now: deps.now,
  });

  if (session.status === "expired") {
    throw new AuthorizationError(
      "Your table session has expired. Please scan the table QR code again.",
    );
  }
  if (session.status === "revoked") {
    throw new AuthorizationError(
      "This table session was ended by restaurant staff. Please ask staff or scan the QR code again.",
    );
  }
  if (session.status === "rejected") {
    throw new AuthorizationError(
      "This table check-in was not approved by restaurant staff. Please ask your server for assistance.",
    );
  }
  if (session.status === "pending_verification") {
    throw new AuthorizationError(
      "Please complete table location verification before viewing the menu or placing an order.",
    );
  }
  if (session.status === "pending_staff_approval") {
    throw new AuthorizationError(
      "Your table check-in is waiting for staff approval before ordering is enabled.",
    );
  }
  if (session.status !== "active") {
    throw new AuthorizationError("Your table session is not active for ordering.");
  }

  if (session.restaurantStatus && session.restaurantStatus !== "active") {
    throw new AuthorizationError("This restaurant is currently not accepting orders.");
  }
  if (session.restaurantOrderingEnabled === false) {
    throw new AuthorizationError("Ordering is currently disabled for this restaurant.");
  }
  if (session.branchStatus && session.branchStatus !== "active") {
    throw new AuthorizationError("This branch is currently inactive.");
  }
  if (session.branchOrderingEnabled === false) {
    throw new AuthorizationError("Ordering is currently disabled at this branch.");
  }
  if (session.tableStatus && session.tableStatus !== "active") {
    throw new AuthorizationError("This table is currently inactive for ordering.");
  }

  return session;
}

export async function getCustomerMenu(
  request: Request | null | undefined,
  deps: OrderServiceDeps = {},
): Promise<CustomerMenuPayload> {
  const orderRepo = deps.orderRepo ?? supabaseOrderRepository;
  const now = deps.now ? deps.now() : new Date();

  const clientId = getClientIdentifier(request);
  enforceRateLimit({
    bucket: "guest:menu",
    key: clientId,
    limit: 60,
    windowMs: 60_000,
    nowMs: now.getTime(),
  });

  const session = await requireAuthorizedOrderingSession(request, deps);
  const { categories, items } = await orderRepo.getCustomerBranchMenu(
    session.restaurantId,
    session.branchId,
  );

  return {
    session: toPublicGuestSessionView(session),
    categories,
    items,
  };
}

interface EvaluatedCartResult {
  issues: CartValidationIssue[];
  atomicItems: CreateOrderAtomicInput["items"];
  pricing: OrderPricingSummary;
}

async function evaluateCartItems(
  session: GuestSessionContext,
  rawItems: {
    cartItemId?: string | undefined;
    menuItemId: string;
    variantId: string | null;
    modifierOptionIds: string[];
    quantity: number;
    specialInstructions: string | null;
    expectedUnitPrice?: number | undefined;
  }[],
  orderRepo: OrderRepository,
): Promise<EvaluatedCartResult> {
  const snapshot = await orderRepo.getOrderableMenuSnapshot(
    session.restaurantId,
    session.branchId,
    rawItems.map((i) => i.menuItemId),
  );

  const issues: CartValidationIssue[] = [];
  const atomicItems: CreateOrderAtomicInput["items"] = [];
  const lineTotalCentsList: number[] = [];

  for (let idx = 0; idx < rawItems.length; idx++) {
    const line = rawItems[idx]!;
    const cartItemId = line.cartItemId ?? `line-${idx}`;
    const item = snapshot.get(line.menuItemId);

    if (
      !item ||
      item.restaurantId !== session.restaurantId ||
      !item.isActive ||
      item.archivedAt !== null ||
      !item.categoryIsActive ||
      item.categoryArchivedAt !== null ||
      !item.branchAvailable
    ) {
      issues.push({
        cartItemId,
        menuItemId: line.menuItemId,
        code: "ITEM_UNAVAILABLE",
        message: item
          ? `"${item.name}" is no longer available at this branch.`
          : "One of the items in your cart is no longer available.",
      });
      continue;
    }

    let baseUnitPrice = item.basePrice;
    let variantSnapshot: CreateOrderAtomicInput["items"][number]["variant"] = null;

    if (item.pricingMode === "variant") {
      const selectedVariant = line.variantId
        ? item.variants.find((v) => v.id === line.variantId && v.isActive && v.archivedAt === null)
        : undefined;

      if (!selectedVariant) {
        issues.push({
          cartItemId,
          menuItemId: item.id,
          code: "VARIANT_UNAVAILABLE",
          message: `The selected option for "${item.name}" is no longer available. Please choose another option.`,
        });
        continue;
      }

      baseUnitPrice = selectedVariant.price;
      variantSnapshot = {
        item_variant_id: selectedVariant.id,
        variant_name_snapshot: selectedVariant.name,
        unit_price_snapshot: selectedVariant.price,
      };
    } else if (line.variantId !== null) {
      issues.push({
        cartItemId,
        menuItemId: item.id,
        code: "VARIANT_UNAVAILABLE",
        message: `"${item.name}" no longer uses variant pricing. Please re-add it to your cart.`,
      });
      continue;
    }

    const activeModifierGroups = item.modifierGroups.filter(
      (g) => g.isActive && g.archivedAt === null,
    );
    const modCheck = validateModifierSelections(activeModifierGroups, line.modifierOptionIds);

    if (!modCheck.valid) {
      issues.push({
        cartItemId,
        menuItemId: item.id,
        code: modCheck.errors.some((e) => e.includes("no longer available"))
          ? "MODIFIER_UNAVAILABLE"
          : "MODIFIER_RULES_CHANGED",
        message: `${item.name}: ${modCheck.errors[0]}`,
      });
      continue;
    }

    const itemPricing = calculateItemPricingCents({
      baseUnitPrice,
      modifierUnitTotalCents: modCheck.modifierUnitTotalCents,
      quantity: line.quantity,
    });

    const computedUnitPrice = centsToNumericPrice(itemPricing.unitPriceCents);
    if (
      line.expectedUnitPrice !== undefined &&
      Math.round(line.expectedUnitPrice * 100) !== itemPricing.unitPriceCents
    ) {
      issues.push({
        cartItemId,
        menuItemId: item.id,
        code: "PRICE_CHANGED",
        message: `The price for "${item.name}" was updated to ${computedUnitPrice.toFixed(2)}. Please review your cart.`,
      });
    }

    lineTotalCentsList.push(itemPricing.lineTotalCents);
    atomicItems.push({
      menu_item_id: item.id,
      item_name_snapshot: item.name,
      pricing_mode_snapshot: item.pricingMode,
      quantity: line.quantity,
      base_unit_price: centsToNumericPrice(itemPricing.baseUnitPriceCents),
      modifier_unit_total: centsToNumericPrice(itemPricing.modifierUnitTotalCents),
      unit_price: computedUnitPrice,
      line_total: centsToNumericPrice(itemPricing.lineTotalCents),
      special_instructions: line.specialInstructions,
      variant: variantSnapshot,
      modifiers: modCheck.selectedModifiers.map((m) => ({
        modifier_group_id: m.modifierGroupId,
        modifier_option_id: m.modifierOptionId,
        group_name_snapshot: m.groupName,
        option_name_snapshot: m.optionName,
        additional_price_snapshot: m.additionalPrice,
      })),
    });
  }

  const pricing = calculateOrderTotals({
    lineTotalCentsList,
    taxRatePercent: session.restaurantTaxRatePercent ?? 0,
    serviceChargePercent: session.restaurantServiceChargePercent ?? 0,
  });

  return { issues, atomicItems, pricing };
}

export async function validateCustomerCart(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: OrderServiceDeps = {},
): Promise<{
  valid: boolean;
  issues: CartValidationIssue[];
  pricing: OrderPricingSummary;
}> {
  const orderRepo = deps.orderRepo ?? supabaseOrderRepository;
  const session = await requireAuthorizedOrderingSession(request, deps);
  const input = parseWithSchema(validateCartRequestSchema, rawInput);

  const evaluated = await evaluateCartItems(session, input.items, orderRepo);
  return {
    valid: evaluated.issues.length === 0,
    issues: evaluated.issues,
    pricing: evaluated.pricing,
  };
}

export async function placeGuestOrder(
  request: Request | null | undefined,
  rawInput: unknown,
  deps: OrderServiceDeps = {},
): Promise<OrderConfirmationView> {
  const orderRepo = deps.orderRepo ?? supabaseOrderRepository;
  const now = deps.now ? deps.now() : new Date();

  const clientId = getClientIdentifier(request);
  enforceRateLimit({
    bucket: "guest:place-order",
    key: clientId,
    limit: 15,
    windowMs: 60_000,
    nowMs: now.getTime(),
  });

  const session = await requireAuthorizedOrderingSession(request, deps);

  enforceRateLimit({
    bucket: "guest:place-order-session",
    key: session.id,
    limit: 10,
    windowMs: 60_000,
    nowMs: now.getTime(),
  });

  const input = parseWithSchema(createGuestOrderSchema, rawInput);

  const evaluated = await evaluateCartItems(session, input.items, orderRepo);
  if (evaluated.issues.length > 0) {
    throw new ConflictError(
      evaluated.issues[0]?.message ??
        "Some items in your cart changed or are unavailable. Please review your cart.",
    );
  }

  if (evaluated.atomicItems.length === 0) {
    throw new ValidationError("Your cart is empty.");
  }

  const orderNumber = generateOrderNumber(now);
  const created = await orderRepo.createOrderAtomic({
    restaurantId: session.restaurantId,
    branchId: session.branchId,
    tableId: session.tableId,
    guestSessionId: session.id,
    idempotencyKey: input.idempotencyKey,
    orderNumber,
    paymentMethod: input.paymentMethod,
    subtotal: evaluated.pricing.subtotal,
    taxAmount: evaluated.pricing.taxAmount,
    serviceCharge: evaluated.pricing.serviceCharge,
    totalAmount: evaluated.pricing.totalAmount,
    customerNote: input.customerNote ?? null,
    items: evaluated.atomicItems,
  });

  const confirmation = await orderRepo.findOrderConfirmationForSession(created.orderId, session.id);
  if (!confirmation) {
    throw new NotFoundError("Order confirmation could not be loaded.");
  }

  return {
    ...confirmation,
    deduplicated: created.deduplicated,
  };
}

export async function getGuestOrderConfirmation(
  request: Request | null | undefined,
  orderId: string,
  deps: OrderServiceDeps = {},
): Promise<OrderConfirmationView> {
  const orderRepo = deps.orderRepo ?? supabaseOrderRepository;
  const parsed = parseWithSchema(orderIdParamSchema, { orderId });
  const session = await getActiveGuestSessionContext(request, {
    sessionRepo: deps.sessionRepo,
    now: deps.now,
  });

  const confirmation = await orderRepo.findOrderConfirmationForSession(parsed.orderId, session.id);
  if (!confirmation) {
    throw new NotFoundError("Order not found for your table session.");
  }

  return confirmation;
}

export async function listGuestSessionOrders(
  request: Request | null | undefined,
  deps: OrderServiceDeps = {},
): Promise<OrderConfirmationView[]> {
  const orderRepo = deps.orderRepo ?? supabaseOrderRepository;
  const session = await getActiveGuestSessionContext(request, {
    sessionRepo: deps.sessionRepo,
    now: deps.now,
  });

  return orderRepo.listOrdersForSession(session.id);
}
