import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors/app-error";
import type {
  MenuPricingMode,
  OrderPaymentMethod,
  OrderPaymentStatus,
  OrderStatus,
} from "@/types/domain";
import type { KitchenStatusFilter } from "./kitchen.schema";
import type {
  KitchenOrderItemView,
  KitchenOrderView,
  KitchenStatusCounts,
  OrderStatusHistoryEntry,
} from "./kitchen.types";

export interface KitchenRepository {
  listOrders(input: {
    restaurantId: string;
    branchId: string | null;
    statusFilter: KitchenStatusFilter;
    search: string | null;
    limit: number;
    offset: number;
  }): Promise<{
    orders: KitchenOrderView[];
    counts: KitchenStatusCounts;
    hasMore: boolean;
  }>;
  findOrderById(restaurantId: string, orderId: string): Promise<KitchenOrderView | null>;
  listOrderStatusHistory(
    restaurantId: string,
    orderId: string,
  ): Promise<OrderStatusHistoryEntry[]>;
  transitionOrderStatusAtomic(input: {
    restaurantId: string;
    orderId: string;
    actorId: string;
    newStatus: OrderStatus;
    expectedCurrentStatus?: OrderStatus | null | undefined;
    reason?: string | null | undefined;
  }): Promise<{
    orderId: string;
    previousStatus: OrderStatus;
    newStatus: OrderStatus;
    updatedAt: string;
  }>;
}

type RawOrderRow = {
  id: string;
  restaurant_id: string;
  branch_id: string;
  table_id: string;
  order_number: string;
  status: string;
  payment_method: string;
  payment_status: string;
  total_amount: number;
  customer_note: string | null;
  placed_at: string;
  updated_at: string;
};

async function hydrateKitchenOrders(
  restaurantId: string,
  orderRows: RawOrderRow[],
): Promise<KitchenOrderView[]> {
  if (orderRows.length === 0) return [];

  const orderIds = orderRows.map((o) => o.id);
  const branchIds = Array.from(new Set(orderRows.map((o) => o.branch_id)));
  const tableIds = Array.from(new Set(orderRows.map((o) => o.table_id)));

  const [branchesRes, tablesRes, itemsRes] = await Promise.all([
    supabaseAdmin
      .from("branches")
      .select("id, name")
      .eq("restaurant_id", restaurantId)
      .in("id", branchIds),
    supabaseAdmin
      .from("restaurant_tables")
      .select("id, table_number, display_name")
      .eq("restaurant_id", restaurantId)
      .in("id", tableIds),
    supabaseAdmin
      .from("order_items")
      .select(
        "id, order_id, menu_item_id, item_name_snapshot, pricing_mode_snapshot, quantity, special_instructions",
      )
      .eq("restaurant_id", restaurantId)
      .in("order_id", orderIds)
      .order("created_at", { ascending: true }),
  ]);

  const branchNameById = new Map((branchesRes.data ?? []).map((b) => [b.id, b.name]));
  const tableById = new Map((tablesRes.data ?? []).map((t) => [t.id, t]));
  const itemRows = itemsRes.data ?? [];
  const itemIds = itemRows.map((i) => i.id);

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
            .select("order_item_id, group_name_snapshot, option_name_snapshot")
            .eq("restaurant_id", restaurantId)
            .in("order_item_id", itemIds)
            .order("created_at", { ascending: true }),
        ])
      : [{ data: [] }, { data: [] }];

  const variantByItemId = new Map(
    (variantsRes.data ?? []).map((v) => [v.order_item_id, v.variant_name_snapshot]),
  );

  const modifiersByItemId = new Map<string, KitchenOrderItemView["modifiers"]>();
  for (const mod of modifiersRes.data ?? []) {
    const list = modifiersByItemId.get(mod.order_item_id) ?? [];
    list.push({
      groupName: mod.group_name_snapshot,
      optionName: mod.option_name_snapshot,
    });
    modifiersByItemId.set(mod.order_item_id, list);
  }

  const itemsByOrderId = new Map<string, KitchenOrderItemView[]>();
  for (const row of itemRows) {
    const list = itemsByOrderId.get(row.order_id) ?? [];
    list.push({
      id: row.id,
      menuItemId: row.menu_item_id,
      itemName: row.item_name_snapshot,
      pricingMode: row.pricing_mode_snapshot as MenuPricingMode,
      quantity: row.quantity,
      specialInstructions: row.special_instructions,
      variantName: variantByItemId.get(row.id) ?? null,
      modifiers: modifiersByItemId.get(row.id) ?? [],
    });
    itemsByOrderId.set(row.order_id, list);
  }

  return orderRows.map((o) => {
    const table = tableById.get(o.table_id);
    return {
      id: o.id,
      restaurantId: o.restaurant_id,
      branchId: o.branch_id,
      branchName: branchNameById.get(o.branch_id) ?? "Branch",
      tableId: o.table_id,
      tableNumber: table?.table_number ?? "?",
      tableDisplayName: table?.display_name ?? "Table",
      orderNumber: o.order_number,
      status: o.status as OrderStatus,
      paymentMethod: o.payment_method as OrderPaymentMethod,
      paymentStatus: o.payment_status as OrderPaymentStatus,
      totalAmount: Number(o.total_amount),
      customerNote: o.customer_note,
      placedAt: o.placed_at,
      updatedAt: o.updated_at,
      items: itemsByOrderId.get(o.id) ?? [],
    };
  });
}

export const supabaseKitchenRepository: KitchenRepository = {
  async listOrders(input) {
    let countsQuery = supabaseAdmin
      .from("orders")
      .select("status")
      .eq("restaurant_id", input.restaurantId);

    if (input.branchId) {
      countsQuery = countsQuery.eq("branch_id", input.branchId);
    }

    let listQuery = supabaseAdmin
      .from("orders")
      .select(
        "id, restaurant_id, branch_id, table_id, order_number, status, payment_method, payment_status, total_amount, customer_note, placed_at, updated_at",
      )
      .eq("restaurant_id", input.restaurantId);

    if (input.branchId) {
      listQuery = listQuery.eq("branch_id", input.branchId);
    }

    if (input.statusFilter === "active") {
      listQuery = listQuery.in("status", ["placed", "confirmed", "preparing", "ready"]);
    } else if (input.statusFilter !== "all") {
      listQuery = listQuery.eq("status", input.statusFilter);
    }

    if (input.search) {
      listQuery = listQuery.ilike("order_number", `%${input.search}%`);
    }

    listQuery = listQuery
      .order("placed_at", { ascending: input.statusFilter === "active" })
      .range(input.offset, input.offset + input.limit);

    const [countsRes, listRes] = await Promise.all([countsQuery, listQuery]);

    const counts: KitchenStatusCounts = {
      placed: 0,
      confirmed: 0,
      preparing: 0,
      ready: 0,
      served: 0,
      cancelled: 0,
    };

    for (const row of countsRes.data ?? []) {
      const s = row.status as OrderStatus;
      if (s in counts) {
        counts[s] += 1;
      }
    }

    const rawRows = (listRes.data ?? []) as RawOrderRow[];
    const hasMore = rawRows.length > input.limit;
    const sliced = hasMore ? rawRows.slice(0, input.limit) : rawRows;
    const orders = await hydrateKitchenOrders(input.restaurantId, sliced);

    return { orders, counts, hasMore };
  },

  async findOrderById(restaurantId: string, orderId: string): Promise<KitchenOrderView | null> {
    const { data, error } = await supabaseAdmin
      .from("orders")
      .select(
        "id, restaurant_id, branch_id, table_id, order_number, status, payment_method, payment_status, total_amount, customer_note, placed_at, updated_at",
      )
      .eq("restaurant_id", restaurantId)
      .eq("id", orderId)
      .maybeSingle();

    if (error || !data) return null;
    const hydrated = await hydrateKitchenOrders(restaurantId, [data as RawOrderRow]);
    return hydrated[0] ?? null;
  },

  async listOrderStatusHistory(
    restaurantId: string,
    orderId: string,
  ): Promise<OrderStatusHistoryEntry[]> {
    const { data, error } = await supabaseAdmin
      .from("order_status_history")
      .select("id, order_id, previous_status, new_status, changed_by, reason, created_at")
      .eq("restaurant_id", restaurantId)
      .eq("order_id", orderId)
      .order("created_at", { ascending: false });

    if (error || !data) return [];

    const actorIds = Array.from(
      new Set(data.map((r) => r.changed_by).filter((id): id is string => Boolean(id))),
    );
    const profilesRes =
      actorIds.length > 0
        ? await supabaseAdmin.from("user_profiles").select("id, full_name").in("id", actorIds)
        : { data: [] };

    const nameById = new Map((profilesRes.data ?? []).map((p) => [p.id, p.full_name]));

    return data.map((row) => ({
      id: row.id,
      orderId: row.order_id,
      previousStatus: (row.previous_status as OrderStatus | null) ?? null,
      newStatus: row.new_status as OrderStatus,
      changedBy: row.changed_by,
      changedByName: row.changed_by ? (nameById.get(row.changed_by) ?? "Staff") : "System",
      reason: row.reason,
      createdAt: row.created_at,
    }));
  },

  async transitionOrderStatusAtomic(input) {
    const { data, error } = await supabaseAdmin.rpc("transition_order_status", {
      p_restaurant_id: input.restaurantId,
      p_order_id: input.orderId,
      p_actor_id: input.actorId,
      p_new_status: input.newStatus,
      p_expected_current_status: input.expectedCurrentStatus ?? null,
      p_reason: input.reason ?? null,
    });

    if (error) {
      if (error.message.includes("ORDER_NOT_FOUND")) {
        throw new NotFoundError("Order was not found in this restaurant.");
      }
      if (error.message.includes("CONCURRENT_STATUS_CONFLICT")) {
        throw new ConflictError(
          "Order status was already updated by another staff member. Refreshing latest status.",
        );
      }
      if (error.message.includes("INVALID_STATUS_TRANSITION")) {
        throw new ValidationError("This order status transition is not permitted.");
      }
      throw new Error(`Failed to update order status: ${error.message}`);
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      throw new Error("Order status transition RPC returned no result.");
    }

    return {
      orderId: row.order_id,
      previousStatus: row.previous_status as OrderStatus,
      newStatus: row.new_status as OrderStatus,
      updatedAt: row.updated_at,
    };
  },
};
