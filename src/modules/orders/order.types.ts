import type { PublicGuestSessionView } from "@/modules/guest-sessions/guest-session.types";
import type {
  DietaryLabel,
  MenuPricingMode,
  ModifierSelectionType,
  OrderPaymentMethod,
  OrderPaymentStatus,
  OrderStatus,
} from "@/types/domain";

export interface CustomerMenuCategoryView {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  sortOrder: number;
}

export interface CustomerMenuVariantView {
  id: string;
  name: string;
  price: number;
  sortOrder: number;
}

export interface CustomerModifierOptionView {
  id: string;
  name: string;
  additionalPrice: number;
  sortOrder: number;
}

export interface CustomerModifierGroupView {
  id: string;
  name: string;
  selectionType: ModifierSelectionType;
  minSelections: number;
  maxSelections: number;
  isRequired: boolean;
  sortOrder: number;
  options: CustomerModifierOptionView[];
}

export interface CustomerMenuItemView {
  id: string;
  categoryId: string;
  name: string;
  shortDescription: string | null;
  description: string | null;
  imageUrl: string | null;
  pricingMode: MenuPricingMode;
  basePrice: number;
  displayPrice: number;
  preparationTimeMinutes: number;
  dietaryLabels: DietaryLabel[];
  sortOrder: number;
  variants: CustomerMenuVariantView[];
  modifierGroups: CustomerModifierGroupView[];
}

export interface CustomerMenuPayload {
  session: PublicGuestSessionView;
  categories: CustomerMenuCategoryView[];
  items: CustomerMenuItemView[];
}

export interface CartModifierSelection {
  modifierGroupId: string;
  modifierOptionId: string;
  groupName: string;
  optionName: string;
  additionalPrice: number;
}

export interface CartLineItem {
  cartItemId: string;
  menuItemId: string;
  itemName: string;
  imageUrl: string | null;
  pricingMode: MenuPricingMode;
  quantity: number;
  variantId: string | null;
  variantName: string | null;
  baseUnitPrice: number;
  modifiers: CartModifierSelection[];
  modifierUnitTotal: number;
  unitPrice: number;
  lineTotal: number;
  specialInstructions: string | null;
}

export interface CartValidationIssue {
  cartItemId: string;
  menuItemId: string;
  code:
    | "ITEM_UNAVAILABLE"
    | "VARIANT_UNAVAILABLE"
    | "MODIFIER_UNAVAILABLE"
    | "MODIFIER_RULES_CHANGED"
    | "PRICE_CHANGED"
    | "INVALID_QUANTITY";
  message: string;
}

export interface OrderPricingSummary {
  subtotal: number;
  taxAmount: number;
  serviceCharge: number;
  totalAmount: number;
  taxRatePercent: number;
  serviceChargePercent: number;
}

export interface OrderItemConfirmationView {
  id: string;
  menuItemId: string;
  itemName: string;
  pricingMode: MenuPricingMode;
  quantity: number;
  baseUnitPrice: number;
  modifierUnitTotal: number;
  unitPrice: number;
  lineTotal: number;
  specialInstructions: string | null;
  variant: {
    itemVariantId: string;
    variantName: string;
    unitPrice: number;
  } | null;
  modifiers: {
    modifierGroupId: string;
    modifierOptionId: string;
    groupName: string;
    optionName: string;
    additionalPrice: number;
  }[];
}

export interface OrderConfirmationView {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: OrderPaymentMethod;
  paymentStatus: OrderPaymentStatus;
  subtotal: number;
  taxAmount: number;
  serviceCharge: number;
  totalAmount: number;
  customerNote: string | null;
  placedAt: string;
  restaurant: {
    name: string;
    slug: string;
    logoUrl: string | null;
  };
  branch: {
    name: string;
    address: string | null;
  };
  table: {
    tableNumber: string;
    displayName: string;
  };
  items: OrderItemConfirmationView[];
  deduplicated?: boolean | undefined;
}
