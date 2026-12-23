import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors/app-error";
import type {
  OrderPaymentMethod,
  OrderPaymentStatus,
  OrderStatus,
  PaymentTransactionType,
} from "@/types/domain";
import type {
  DigitalReceiptView,
  PaymentOrderItemSnapshot,
  PaymentRecordView,
  PaymentTransactionView,
  UnpaidOrderView,
} from "./payment.types";

export interface PaymentRepository {
  listUnpaidOrders(input: {
    restaurantId: string;
    branchId: string | null;
    paymentMethod: OrderPaymentMethod | null;
    tableNumber: string | null;
    date: string | null;
    search: string | null;
    limit: number;
    offset: number;
  }): Promise<{ orders: UnpaidOrderView[]; hasMore: boolean }>;

  findOrderForPayment(restaurantId: string, orderId: string): Promise<UnpaidOrderView | null>;

  collectCashPaymentAtomic(input: {
    restaurantId: string;
    orderId: string;
    actorId: string;
    idempotencyKey: string;
    receiptNumber: string;
    paymentMethod: OrderPaymentMethod;
    amountReceived: number;
  }): Promise<{ paymentId: string; deduplicated: boolean }>;

  findPaymentById(restaurantId: string, paymentId: string): Promise<PaymentRecordView | null>;

  listPaymentHistory(input: {
    restaurantId: string;
    branchId: string | null;
    paymentMethod: OrderPaymentMethod | null;
    paymentStatus: "paid" | "partially_refunded" | "refunded" | null;
    dateFrom: string | null;
    dateTo: string | null;
    search: string | null;
    limit: number;
    offset: number;
  }): Promise<{ payments: PaymentRecordView[]; hasMore: boolean }>;

  getDigitalReceipt(restaurantId: string, paymentId: string): Promise<DigitalReceiptView | null>;

  refundCashPaymentAtomic(input: {
    restaurantId: string;
    paymentId: string;
    actorId: string;
    refundAmount: number;
    reason: string;
  }): Promise<{
    paymentId: string;
    newPaymentStatus: "partially_refunded" | "refunded";
    totalRefunded: number;
  }>;
}

async function hydrateOrderItemsSnapshot(
  restaurantId: string,
  orderIds: string[],
): Promise<Map<string, PaymentOrderItemSnapshot[]>> {
  const result = new Map<string, PaymentOrderItemSnapshot[]>();
  if (orderIds.length === 0) return result;

  const { data: itemRows } = await supabaseAdmin
    .from("order_items")
    .select(
      "id, order_id, item_name_snapshot, quantity, base_unit_price, modifier_unit_total, unit_price, line_total, special_instructions",
    )
    .eq("restaurant_id", restaurantId)
    .in("order_id", orderIds)
    .order("created_at", { ascending: true });

  const items = itemRows ?? [];
  const itemIds = items.map((i) => i.id);

  const [variantsRes, modifiersRes] =
    itemIds.length > 0
      ? await Promise.all([
          supabaseAdmin
            .from("order_item_variants")
            .select("order_item_id, variant_name_snapshot")
            .eq("restaurant_id", restaurantId)
            .in("order_item_id", itemIds),
          supabaseAdmin
            .from("order_item_modifiers")
            .select(
              "order_item_id, group_name_snapshot, option_name_snapshot, additional_price_snapshot",
            )
            .eq("restaurant_id", restaurantId)
            .in("order_item_id", itemIds)
            .order("created_at", { ascending: true }),
        ])
      : [{ data: [] }, { data: [] }];

  const variantByItem = new Map(
    (variantsRes.data ?? []).map((v) => [v.order_item_id, v.variant_name_snapshot]),
  );

  const modsByItem = new Map<string, PaymentOrderItemSnapshot["modifiers"]>();
  for (const m of modifiersRes.data ?? []) {
    const list = modsByItem.get(m.order_item_id) ?? [];
    list.push({
      groupName: m.group_name_snapshot,
      optionName: m.option_name_snapshot,
      additionalPrice: Number(m.additional_price_snapshot),
    });
    modsByItem.set(m.order_item_id, list);
  }

  for (const row of items) {
    const list = result.get(row.order_id) ?? [];
    list.push({
      id: row.id,
      itemName: row.item_name_snapshot,
      quantity: row.quantity,
      baseUnitPrice: Number(row.base_unit_price),
      modifierUnitTotal: Number(row.modifier_unit_total),
      unitPrice: Number(row.unit_price),
      lineTotal: Number(row.line_total),
      specialInstructions: row.special_instructions,
      variantName: variantByItem.get(row.id) ?? null,
      modifiers: modsByItem.get(row.id) ?? [],
    });
    result.set(row.order_id, list);
  }

  return result;
}

async function hydratePaymentRecords(
  restaurantId: string,
  rows: {
    id: string;
    restaurant_id: string;
    branch_id: string;
    order_id: string;
    receipt_number: string;
    payment_method: string;
    amount: number;
    amount_received: number;
    change_amount: number;
    refunded_amount: number;
    payment_status: string;
    received_by: string | null;
    received_at: string;
    refunded_by: string | null;
    refunded_at: string | null;
    refund_reason: string | null;
  }[],
): Promise<PaymentRecordView[]> {
  if (rows.length === 0) return [];

  const branchIds = Array.from(new Set(rows.map((r) => r.branch_id)));
  const orderIds = Array.from(new Set(rows.map((r) => r.order_id)));
  const staffIds = Array.from(
    new Set(
      rows
        .flatMap((r) => [r.received_by, r.refunded_by])
        .filter((id): id is string => Boolean(id)),
    ),
  );

  const [branchesRes, ordersRes, profilesRes] = await Promise.all([
    supabaseAdmin
      .from("branches")
      .select("id, name")
      .eq("restaurant_id", restaurantId)
      .in("id", branchIds),
    supabaseAdmin
      .from("orders")
      .select("id, order_number, table_id")
      .eq("restaurant_id", restaurantId)
      .in("id", orderIds),
    staffIds.length > 0
      ? supabaseAdmin.from("user_profiles").select("id, full_name").in("id", staffIds)
      : Promise.resolve({ data: [] }),
  ]);

  const tableIds = Array.from(new Set((ordersRes.data ?? []).map((o) => o.table_id)));
  const tablesRes =
    tableIds.length > 0
      ? await supabaseAdmin
          .from("restaurant_tables")
          .select("id, table_number, display_name")
          .eq("restaurant_id", restaurantId)
          .in("id", tableIds)
      : { data: [] };

  const branchById = new Map((branchesRes.data ?? []).map((b) => [b.id, b.name]));
  const orderById = new Map((ordersRes.data ?? []).map((o) => [o.id, o]));
  const tableById = new Map((tablesRes.data ?? []).map((t) => [t.id, t]));
  const staffById = new Map((profilesRes.data ?? []).map((p) => [p.id, p.full_name]));

  return rows.map((r) => {
    const order = orderById.get(r.order_id);
    const table = order ? tableById.get(order.table_id) : undefined;
    return {
      id: r.id,
      restaurantId: r.restaurant_id,
      branchId: r.branch_id,
      branchName: branchById.get(r.branch_id) ?? "Branch",
      orderId: r.order_id,
      orderNumber: order?.order_number ?? "Order",
      tableNumber: table?.table_number ?? "?",
      tableDisplayName: table?.display_name ?? "Table",
      receiptNumber: r.receipt_number,
      paymentMethod: r.payment_method as OrderPaymentMethod,
      amount: Number(r.amount),
      amountReceived: Number(r.amount_received),
      changeAmount: Number(r.change_amount),
      refundedAmount: Number(r.refunded_amount),
      paymentStatus: r.payment_status as PaymentRecordView["paymentStatus"],
      receivedBy: r.received_by,
      receivedByName: r.received_by ? (staffById.get(r.received_by) ?? "Staff") : null,
      receivedAt: r.received_at,
      refundedBy: r.refunded_by,
      refundedByName: r.refunded_by ? (staffById.get(r.refunded_by) ?? "Manager") : null,
      refundedAt: r.refunded_at,
      refundReason: r.refund_reason,
    };
  });
}

export const supabasePaymentRepository: PaymentRepository = {
  async listUnpaidOrders(input) {
    let query = supabaseAdmin
      .from("orders")
      .select(
        "id, restaurant_id, branch_id, table_id, order_number, status, payment_method, payment_status, subtotal, tax_amount, service_charge, total_amount, customer_note, placed_at",
      )
      .eq("restaurant_id", input.restaurantId)
      .eq("payment_status", "pending")
      .neq("status", "cancelled");

    if (input.branchId) {
      query = query.eq("branch_id", input.branchId);
    }
    if (input.paymentMethod) {
      query = query.eq("payment_method", input.paymentMethod);
    }
    if (input.search) {
      query = query.ilike("order_number", `%${input.search}%`);
    }
    if (input.date) {
      query = query
        .gte("placed_at", `${input.date}T00:00:00.000Z`)
        .lte("placed_at", `${input.date}T23:59:59.999Z`);
    }

    const { data, error } = await query
      .order("placed_at", { ascending: false })
      .range(input.offset, input.offset + input.limit);

    if (error || !data) return { orders: [], hasMore: false };

    const hasMore = data.length > input.limit;
    const rows = hasMore ? data.slice(0, input.limit) : data;
    if (rows.length === 0) return { orders: [], hasMore: false };

    const branchIds = Array.from(new Set(rows.map((r) => r.branch_id)));
    const tableIds = Array.from(new Set(rows.map((r) => r.table_id)));
    const orderIds = rows.map((r) => r.id);

    const [branchesRes, tablesRes, itemsByOrder] = await Promise.all([
      supabaseAdmin
        .from("branches")
        .select("id, name")
        .eq("restaurant_id", input.restaurantId)
        .in("id", branchIds),
      supabaseAdmin
        .from("restaurant_tables")
        .select("id, table_number, display_name")
        .eq("restaurant_id", input.restaurantId)
        .in("id", tableIds),
      hydrateOrderItemsSnapshot(input.restaurantId, orderIds),
    ]);

    const branchById = new Map((branchesRes.data ?? []).map((b) => [b.id, b.name]));
    const tableById = new Map((tablesRes.data ?? []).map((t) => [t.id, t]));

    let orders: UnpaidOrderView[] = rows.map((o) => {
      const table = tableById.get(o.table_id);
      return {
        id: o.id,
        restaurantId: o.restaurant_id,
        branchId: o.branch_id,
        branchName: branchById.get(o.branch_id) ?? "Branch",
        tableId: o.table_id,
        tableNumber: table?.table_number ?? "?",
        tableDisplayName: table?.display_name ?? "Table",
        orderNumber: o.order_number,
        orderStatus: o.status as OrderStatus,
        paymentMethod: o.payment_method as OrderPaymentMethod,
        paymentStatus: o.payment_status as OrderPaymentStatus,
        subtotal: Number(o.subtotal),
        taxAmount: Number(o.tax_amount),
        serviceCharge: Number(o.service_charge),
        totalAmount: Number(o.total_amount),
        customerNote: o.customer_note,
        placedAt: o.placed_at,
        items: itemsByOrder.get(o.id) ?? [],
      };
    });

    if (input.tableNumber) {
      const needle = input.tableNumber.toLowerCase();
      orders = orders.filter((o) => o.tableNumber.toLowerCase().includes(needle));
    }

    return { orders, hasMore };
  },

  async findOrderForPayment(restaurantId, orderId) {
    const { data, error } = await supabaseAdmin
      .from("orders")
      .select(
        "id, restaurant_id, branch_id, table_id, order_number, status, payment_method, payment_status, subtotal, tax_amount, service_charge, total_amount, customer_note, placed_at",
      )
      .eq("restaurant_id", restaurantId)
      .eq("id", orderId)
      .maybeSingle();

    if (error || !data) return null;

    const [branchRes, tableRes, itemsByOrder] = await Promise.all([
      supabaseAdmin
        .from("branches")
        .select("name")
        .eq("restaurant_id", restaurantId)
        .eq("id", data.branch_id)
        .maybeSingle(),
      supabaseAdmin
        .from("restaurant_tables")
        .select("table_number, display_name")
        .eq("restaurant_id", restaurantId)
        .eq("id", data.table_id)
        .maybeSingle(),
      hydrateOrderItemsSnapshot(restaurantId, [data.id]),
    ]);

    return {
      id: data.id,
      restaurantId: data.restaurant_id,
      branchId: data.branch_id,
      branchName: branchRes.data?.name ?? "Branch",
      tableId: data.table_id,
      tableNumber: tableRes.data?.table_number ?? "?",
      tableDisplayName: tableRes.data?.display_name ?? "Table",
      orderNumber: data.order_number,
      orderStatus: data.status as OrderStatus,
      paymentMethod: data.payment_method as OrderPaymentMethod,
      paymentStatus: data.payment_status as OrderPaymentStatus,
      subtotal: Number(data.subtotal),
      taxAmount: Number(data.tax_amount),
      serviceCharge: Number(data.service_charge),
      totalAmount: Number(data.total_amount),
      customerNote: data.customer_note,
      placedAt: data.placed_at,
      items: itemsByOrder.get(data.id) ?? [],
    };
  },

  async collectCashPaymentAtomic(input) {
    const { data, error } = await supabaseAdmin.rpc("collect_cash_payment", {
      p_restaurant_id: input.restaurantId,
      p_order_id: input.orderId,
      p_actor_id: input.actorId,
      p_idempotency_key: input.idempotencyKey,
      p_receipt_number: input.receiptNumber,
      p_payment_method: input.paymentMethod,
      p_amount_received: input.amountReceived,
    });

    if (error) {
      if (error.message.includes("ORDER_NOT_FOUND")) {
        throw new NotFoundError("Order was not found in this restaurant.");
      }
      if (error.message.includes("ORDER_CANCELLED")) {
        throw new ValidationError("Cancelled orders cannot be paid.");
      }
      if (error.message.includes("ORDER_ALREADY_PAID")) {
        throw new ConflictError("This order has already been paid.");
      }
      if (error.message.includes("INSUFFICIENT_CASH")) {
        throw new ValidationError("Cash received must be at least the order total.");
      }
      throw new Error(`Failed to record cash payment: ${error.message}`);
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row || !row.payment_id) {
      throw new Error("Payment RPC did not return a payment ID.");
    }

    return {
      paymentId: row.payment_id,
      deduplicated: Boolean(row.deduplicated),
    };
  },

  async findPaymentById(restaurantId, paymentId) {
    const { data, error } = await supabaseAdmin
      .from("payments")
      .select(
        "id, restaurant_id, branch_id, order_id, receipt_number, payment_method, amount, amount_received, change_amount, refunded_amount, payment_status, received_by, received_at, refunded_by, refunded_at, refund_reason",
      )
      .eq("restaurant_id", restaurantId)
      .eq("id", paymentId)
      .maybeSingle();

    if (error || !data) return null;
    const hydrated = await hydratePaymentRecords(restaurantId, [data]);
    return hydrated[0] ?? null;
  },

  async listPaymentHistory(input) {
    let query = supabaseAdmin
      .from("payments")
      .select(
        "id, restaurant_id, branch_id, order_id, receipt_number, payment_method, amount, amount_received, change_amount, refunded_amount, payment_status, received_by, received_at, refunded_by, refunded_at, refund_reason",
      )
      .eq("restaurant_id", input.restaurantId);

    if (input.branchId) {
      query = query.eq("branch_id", input.branchId);
    }
    if (input.paymentMethod) {
      query = query.eq("payment_method", input.paymentMethod);
    }
    if (input.paymentStatus) {
      query = query.eq("payment_status", input.paymentStatus);
    }
    if (input.dateFrom) {
      query = query.gte("received_at", `${input.dateFrom}T00:00:00.000Z`);
    }
    if (input.dateTo) {
      query = query.lte("received_at", `${input.dateTo}T23:59:59.999Z`);
    }

    const { data, error } = await query
      .order("received_at", { ascending: false })
      .range(input.offset, input.offset + input.limit);

    if (error || !data) return { payments: [], hasMore: false };

    const hasMore = data.length > input.limit;
    const sliced = hasMore ? data.slice(0, input.limit) : data;
    let payments = await hydratePaymentRecords(input.restaurantId, sliced);

    if (input.search) {
      const q = input.search.toLowerCase();
      payments = payments.filter(
        (p) =>
          p.orderNumber.toLowerCase().includes(q) ||
          p.receiptNumber.toLowerCase().includes(q) ||
          p.tableNumber.toLowerCase().includes(q),
      );
    }

    return { payments, hasMore };
  },

  async getDigitalReceipt(restaurantId, paymentId) {
    const payment = await this.findPaymentById(restaurantId, paymentId);
    if (!payment) return null;

    const [restaurantRes, branchRes, orderRes, itemsByOrder, txRes] = await Promise.all([
      supabaseAdmin
        .from("restaurants")
        .select("name, slug, logo_url, address, phone")
        .eq("id", restaurantId)
        .maybeSingle(),
      supabaseAdmin
        .from("branches")
        .select("name, address")
        .eq("restaurant_id", restaurantId)
        .eq("id", payment.branchId)
        .maybeSingle(),
      supabaseAdmin
        .from("orders")
        .select("order_number, placed_at, subtotal, tax_amount, service_charge, total_amount, customer_note")
        .eq("restaurant_id", restaurantId)
        .eq("id", payment.orderId)
        .maybeSingle(),
      hydrateOrderItemsSnapshot(restaurantId, [payment.orderId]),
      supabaseAdmin
        .from("payment_transactions")
        .select(
          "id, payment_id, order_id, transaction_type, amount, amount_received, change_amount, payment_method, performed_by, reason, created_at",
        )
        .eq("restaurant_id", restaurantId)
        .eq("payment_id", payment.id)
        .order("created_at", { ascending: false }),
    ]);

    if (!restaurantRes.data || !orderRes.data) return null;

    const txRows = txRes.data ?? [];
    const actorIds = Array.from(
      new Set(txRows.map((t) => t.performed_by).filter((id): id is string => Boolean(id))),
    );
    const profilesRes =
      actorIds.length > 0
        ? await supabaseAdmin.from("user_profiles").select("id, full_name").in("id", actorIds)
        : { data: [] };
    const nameById = new Map((profilesRes.data ?? []).map((p) => [p.id, p.full_name]));

    const transactions: PaymentTransactionView[] = txRows.map((t) => ({
      id: t.id,
      paymentId: t.payment_id,
      orderId: t.order_id,
      transactionType: t.transaction_type as PaymentTransactionType,
      amount: Number(t.amount),
      amountReceived: t.amount_received !== null ? Number(t.amount_received) : null,
      changeAmount: t.change_amount !== null ? Number(t.change_amount) : null,
      paymentMethod: t.payment_method as OrderPaymentMethod,
      performedBy: t.performed_by,
      performedByName: t.performed_by ? (nameById.get(t.performed_by) ?? "Staff") : null,
      reason: t.reason,
      createdAt: t.created_at,
    }));

    return {
      payment,
      restaurant: {
        name: restaurantRes.data.name,
        slug: restaurantRes.data.slug,
        logoUrl: restaurantRes.data.logo_url,
        address: restaurantRes.data.address,
        phone: restaurantRes.data.phone,
      },
      branch: {
        name: branchRes.data?.name ?? payment.branchName,
        address: branchRes.data?.address ?? null,
      },
      order: {
        orderNumber: orderRes.data.order_number,
        placedAt: orderRes.data.placed_at,
        subtotal: Number(orderRes.data.subtotal),
        taxAmount: Number(orderRes.data.tax_amount),
        serviceCharge: Number(orderRes.data.service_charge),
        totalAmount: Number(orderRes.data.total_amount),
        customerNote: orderRes.data.customer_note,
      },
      items: itemsByOrder.get(payment.orderId) ?? [],
      transactions,
    };
  },

  async refundCashPaymentAtomic(input) {
    const { data, error } = await supabaseAdmin.rpc("refund_cash_payment", {
      p_restaurant_id: input.restaurantId,
      p_payment_id: input.paymentId,
      p_actor_id: input.actorId,
      p_refund_amount: input.refundAmount,
      p_reason: input.reason,
    });

    if (error) {
      if (error.message.includes("PAYMENT_NOT_FOUND")) {
        throw new NotFoundError("Payment record was not found in this restaurant.");
      }
      if (error.message.includes("INVALID_REFUND_AMOUNT")) {
        throw new ValidationError("Refund amount exceeds the remaining paid balance.");
      }
      throw new Error(`Failed to record cash refund: ${error.message}`);
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      throw new Error("Refund RPC returned no result.");
    }

    return {
      paymentId: row.payment_id,
      newPaymentStatus: row.new_payment_status as "partially_refunded" | "refunded",
      totalRefunded: Number(row.total_refunded),
    };
  },
};
