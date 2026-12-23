import type {
  MenuPricingMode,
  OrderPaymentMethod,
  OrderPaymentStatus,
  OrderStatus,
} from "@/types/domain";

export interface KitchenOrderItemView {
  id: string;
  menuItemId: string;
  itemName: string;
  pricingMode: MenuPricingMode;
  quantity: number;
  specialInstructions: string | null;
  variantName: string | null;
  modifiers: {
    groupName: string;
    optionName: string;
  }[];
}

export interface OrderStatusHistoryEntry {
  id: string;
  orderId: string;
  previousStatus: OrderStatus | null;
  newStatus: OrderStatus;
  changedBy: string | null;
  changedByName: string | null;
  reason: string | null;
  createdAt: string;
}

export interface KitchenOrderView {
  id: string;
  restaurantId: string;
  branchId: string;
  branchName: string;
  tableId: string;
  tableNumber: string;
  tableDisplayName: string;
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: OrderPaymentMethod;
  paymentStatus: OrderPaymentStatus;
  totalAmount: number;
  customerNote: string | null;
  placedAt: string;
  updatedAt: string;
  items: KitchenOrderItemView[];
}

export interface KitchenStatusCounts {
  placed: number;
  confirmed: number;
  preparing: number;
  ready: number;
  served: number;
  cancelled: number;
}

export interface KitchenOrdersListResult {
  orders: KitchenOrderView[];
  counts: KitchenStatusCounts;
  hasMore: boolean;
}

export interface KitchenOrderDetailResult {
  order: KitchenOrderView;
  history: OrderStatusHistoryEntry[];
}
