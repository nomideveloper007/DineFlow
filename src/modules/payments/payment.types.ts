import type {
  OrderPaymentMethod,
  OrderPaymentStatus,
  OrderStatus,
  PaymentTransactionType,
} from "@/types/domain";

export interface PaymentOrderItemSnapshot {
  id: string;
  itemName: string;
  quantity: number;
  baseUnitPrice: number;
  modifierUnitTotal: number;
  unitPrice: number;
  lineTotal: number;
  specialInstructions: string | null;
  variantName: string | null;
  modifiers: {
    groupName: string;
    optionName: string;
    additionalPrice: number;
  }[];
}

export interface UnpaidOrderView {
  id: string;
  restaurantId: string;
  branchId: string;
  branchName: string;
  tableId: string;
  tableNumber: string;
  tableDisplayName: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  paymentMethod: OrderPaymentMethod;
  paymentStatus: OrderPaymentStatus;
  subtotal: number;
  taxAmount: number;
  serviceCharge: number;
  totalAmount: number;
  customerNote: string | null;
  placedAt: string;
  items: PaymentOrderItemSnapshot[];
}

export interface PaymentTransactionView {
  id: string;
  paymentId: string;
  orderId: string;
  transactionType: PaymentTransactionType;
  amount: number;
  amountReceived: number | null;
  changeAmount: number | null;
  paymentMethod: OrderPaymentMethod;
  performedBy: string | null;
  performedByName: string | null;
  reason: string | null;
  createdAt: string;
}

export interface PaymentRecordView {
  id: string;
  restaurantId: string;
  branchId: string;
  branchName: string;
  orderId: string;
  orderNumber: string;
  tableNumber: string;
  tableDisplayName: string;
  receiptNumber: string;
  paymentMethod: OrderPaymentMethod;
  amount: number;
  amountReceived: number;
  changeAmount: number;
  refundedAmount: number;
  paymentStatus: "paid" | "partially_refunded" | "refunded";
  receivedBy: string | null;
  receivedByName: string | null;
  receivedAt: string;
  refundedBy: string | null;
  refundedByName: string | null;
  refundedAt: string | null;
  refundReason: string | null;
}

export interface DigitalReceiptView {
  payment: PaymentRecordView;
  restaurant: {
    name: string;
    slug: string;
    logoUrl: string | null;
    address: string | null;
    phone: string | null;
  };
  branch: {
    name: string;
    address: string | null;
  };
  order: {
    orderNumber: string;
    placedAt: string;
    subtotal: number;
    taxAmount: number;
    serviceCharge: number;
    totalAmount: number;
    customerNote: string | null;
  };
  items: PaymentOrderItemSnapshot[];
  transactions: PaymentTransactionView[];
}

export interface CollectCashPaymentResult {
  payment: PaymentRecordView;
  deduplicated: boolean;
}
