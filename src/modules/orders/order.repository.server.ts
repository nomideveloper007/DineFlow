import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import type {
  CustomerMenuCategoryView,
  CustomerMenuItemView,
  CustomerMenuVariantView,
  CustomerModifierGroupView,
  OrderConfirmationView,
  OrderItemConfirmationView,
} from "@/modules/orders/order.types";
import type {
  DietaryLabel,
  MenuPricingMode,
  ModifierSelectionType,
  OrderPaymentMethod,
  OrderPaymentStatus,
  OrderStatus,
} from "@/types/domain";

export interface OrderableMenuItemRecord {
  id: string;
  restaurantId: string;
  categoryId: string;
  categoryIsActive: boolean;
  categoryArchivedAt: string | null;
  name: string;
  shortDescription: string | null;
  description: string | null;
  imageUrl: string | null;
  pricingMode: MenuPricingMode;
  basePrice: number;
  preparationTimeMinutes: number;
  dietaryLabels: DietaryLabel[];
  isActive: boolean;
  archivedAt: string | null;
  sortOrder: number;
  branchAvailable: boolean;
  variants: {
    id: string;
    name: string;
    price: number;
    isActive: boolean;
    archivedAt: string | null;
    sortOrder: number;
  }[];
  modifierGroups: {
    id: string;
    name: string;
    selectionType: ModifierSelectionType;
    minSelections: number;
    maxSelections: number;
    isRequired: boolean;
    isActive: boolean;
    archivedAt: string | null;
    sortOrder: number;
    options: {
      id: string;
      name: string;
      additionalPrice: number;
      isActive: boolean;
      sortOrder: number;
    }[];
  }[];
}

export interface CreateOrderAtomicInput {
  restaurantId: string;
  branchId: string;
  tableId: string;
  guestSessionId: string;
  idempotencyKey: string;
  orderNumber: string;
  paymentMethod: OrderPaymentMethod;
  subtotal: number;
  taxAmount: number;
  serviceCharge: number;
  totalAmount: number;
  customerNote: string | null;
  items: {
    menu_item_id: string;
    item_name_snapshot: string;
    pricing_mode_snapshot: MenuPricingMode;
    quantity: number;
    base_unit_price: number;
    modifier_unit_total: number;
    unit_price: number;
    line_total: number;
    special_instructions: string | null;
    variant: {
      item_variant_id: string;
      variant_name_snapshot: string;
      unit_price_snapshot: number;
    } | null;
    modifiers: {
      modifier_group_id: string;
      modifier_option_id: string;
      group_name_snapshot: string;
      option_name_snapshot: string;
      additional_price_snapshot: number;
    }[];
  }[];
}

export interface OrderRepository {
  getCustomerBranchMenu(
    restaurantId: string,
    branchId: string,
  ): Promise<{
    categories: CustomerMenuCategoryView[];
    items: CustomerMenuItemView[];
  }>;
  getOrderableMenuSnapshot(
    restaurantId: string,
    branchId: string,
    menuItemIds: string[],
  ): Promise<Map<string, OrderableMenuItemRecord>>;
  createOrderAtomic(
    input: CreateOrderAtomicInput,
  ): Promise<{ orderId: string; deduplicated: boolean }>;
  findOrderConfirmationForSession(
    orderId: string,
    guestSessionId: string,
  ): Promise<OrderConfirmationView | null>;
  listOrdersForSession(guestSessionId: string): Promise<OrderConfirmationView[]>;
}

async function hydrateOrderConfirmations(
  orderRows: {
    id: string;
    restaurant_id: string;
    branch_id: string;
    table_id: string;
    order_number: string;
    status: string;
    payment_method: string;
    payment_status: string;
    subtotal: number;
    tax_amount: number;
    service_charge: number;
    total_amount: number;
    customer_note: string | null;
    placed_at: string;
  }[],
): Promise<OrderConfirmationView[]> {
  if (orderRows.length === 0) return [];

  const orderIds = orderRows.map((o) => o.id);
  const first = orderRows[0]!;

  const [restaurantRes, branchRes, tableRes, itemsRes] = await Promise.all([
    supabaseAdmin
      .from("restaurants")
      .select("name, slug, logo_url")
      .eq("id", first.restaurant_id)
      .maybeSingle(),
    supabaseAdmin
      .from("branches")
      .select("name, address")
      .eq("id", first.branch_id)
      .maybeSingle(),
    supabaseAdmin
      .from("restaurant_tables")
      .select("table_number, display_name")
      .eq("id", first.table_id)
      .maybeSingle(),
    supabaseAdmin
      .from("order_items")
      .select(
        "id, order_id, menu_item_id, item_name_snapshot, pricing_mode_snapshot, quantity, base_unit_price, modifier_unit_total, unit_price, line_total, special_instructions",
      )
      .in("order_id", orderIds)
      .order("created_at", { ascending: true }),
  ]);

  const itemRows = itemsRes.data ?? [];
  const itemIds = itemRows.map((i) => i.id);

  const [variantsRes, modifiersRes] =
    itemIds.length > 0
      ? await Promise.all([
          supabaseAdmin
            .from("order_item_variants")
            .select("order_item_id, item_variant_id, variant_name_snapshot, unit_price_snapshot")
            .in("order_item_id", itemIds),
          supabaseAdmin
            .from("order_item_modifiers")
            .select(
              "order_item_id, modifier_group_id, modifier_option_id, group_name_snapshot, option_name_snapshot, additional_price_snapshot",
            )
            .in("order_item_id", itemIds)
            .order("created_at", { ascending: true }),
        ])
      : [{ data: [] }, { data: [] }];

  const variantByItemId = new Map(
    (variantsRes.data ?? []).map((v) => [
      v.order_item_id,
      {
        itemVariantId: v.item_variant_id,
        variantName: v.variant_name_snapshot,
        unitPrice: Number(v.unit_price_snapshot),
      },
    ]),
  );

  const modifiersByItemId = new Map<string, OrderItemConfirmationView["modifiers"]>();
  for (const mod of modifiersRes.data ?? []) {
    const list = modifiersByItemId.get(mod.order_item_id) ?? [];
    list.push({
      modifierGroupId: mod.modifier_group_id,
      modifierOptionId: mod.modifier_option_id,
      groupName: mod.group_name_snapshot,
      optionName: mod.option_name_snapshot,
      additionalPrice: Number(mod.additional_price_snapshot),
    });
    modifiersByItemId.set(mod.order_item_id, list);
  }

  const itemsByOrderId = new Map<string, OrderItemConfirmationView[]>();
  for (const row of itemRows) {
    const list = itemsByOrderId.get(row.order_id) ?? [];
    list.push({
      id: row.id,
      menuItemId: row.menu_item_id,
      itemName: row.item_name_snapshot,
      pricingMode: row.pricing_mode_snapshot as MenuPricingMode,
      quantity: row.quantity,
      baseUnitPrice: Number(row.base_unit_price),
      modifierUnitTotal: Number(row.modifier_unit_total),
      unitPrice: Number(row.unit_price),
      lineTotal: Number(row.line_total),
      specialInstructions: row.special_instructions,
      variant: variantByItemId.get(row.id) ?? null,
      modifiers: modifiersByItemId.get(row.id) ?? [],
    });
    itemsByOrderId.set(row.order_id, list);
  }

  return orderRows.map((order) => ({
    id: order.id,
    orderNumber: order.order_number,
    status: order.status as OrderStatus,
    paymentMethod: order.payment_method as OrderPaymentMethod,
    paymentStatus: order.payment_status as OrderPaymentStatus,
    subtotal: Number(order.subtotal),
    taxAmount: Number(order.tax_amount),
    serviceCharge: Number(order.service_charge),
    totalAmount: Number(order.total_amount),
    customerNote: order.customer_note,
    placedAt: order.placed_at,
    restaurant: {
      name: restaurantRes.data?.name ?? "Restaurant",
      slug: restaurantRes.data?.slug ?? "",
      logoUrl: restaurantRes.data?.logo_url ?? null,
    },
    branch: {
      name: branchRes.data?.name ?? "Branch",
      address: branchRes.data?.address ?? null,
    },
    table: {
      tableNumber: tableRes.data?.table_number ?? "",
      displayName: tableRes.data?.display_name ?? "Table",
    },
    items: itemsByOrderId.get(order.id) ?? [],
  }));
}

export const supabaseOrderRepository: OrderRepository = {
  async getCustomerBranchMenu(
    restaurantId: string,
    branchId: string,
  ): Promise<{
    categories: CustomerMenuCategoryView[];
    items: CustomerMenuItemView[];
  }> {
    const [categoriesRes, itemsRes, availabilityRes, variantsRes, linksRes, groupsRes, optionsRes] =
      await Promise.all([
        supabaseAdmin
          .from("menu_categories")
          .select("id, name, description, image_url, sort_order")
          .eq("restaurant_id", restaurantId)
          .eq("is_active", true)
          .is("archived_at", null)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: true }),
        supabaseAdmin
          .from("menu_items")
          .select(
            "id, category_id, name, short_description, description, image_url, pricing_mode, base_price, preparation_time_minutes, dietary_labels, sort_order",
          )
          .eq("restaurant_id", restaurantId)
          .eq("is_active", true)
          .is("archived_at", null)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: true }),
        supabaseAdmin
          .from("branch_menu_item_availability")
          .select("menu_item_id, is_available")
          .eq("restaurant_id", restaurantId)
          .eq("branch_id", branchId),
        supabaseAdmin
          .from("item_variants")
          .select("id, menu_item_id, name, price, sort_order")
          .eq("restaurant_id", restaurantId)
          .eq("is_active", true)
          .is("archived_at", null)
          .order("sort_order", { ascending: true }),
        supabaseAdmin
          .from("menu_item_modifier_groups")
          .select("menu_item_id, modifier_group_id, sort_order")
          .eq("restaurant_id", restaurantId)
          .order("sort_order", { ascending: true }),
        supabaseAdmin
          .from("modifier_groups")
          .select(
            "id, name, selection_type, min_selections, max_selections, is_required, sort_order",
          )
          .eq("restaurant_id", restaurantId)
          .eq("is_active", true)
          .is("archived_at", null)
          .order("sort_order", { ascending: true }),
        supabaseAdmin
          .from("modifier_options")
          .select("id, modifier_group_id, name, additional_price, sort_order")
          .eq("restaurant_id", restaurantId)
          .eq("is_active", true)
          .order("sort_order", { ascending: true }),
      ]);

    const categories: CustomerMenuCategoryView[] = (categoriesRes.data ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      imageUrl: c.image_url,
      sortOrder: c.sort_order,
    }));
    const activeCategoryIds = new Set(categories.map((c) => c.id));

    const unavailableItemIds = new Set(
      (availabilityRes.data ?? []).filter((a) => !a.is_available).map((a) => a.menu_item_id),
    );

    const variantsByItem = new Map<string, CustomerMenuVariantView[]>();
    for (const v of variantsRes.data ?? []) {
      const list = variantsByItem.get(v.menu_item_id) ?? [];
      list.push({
        id: v.id,
        name: v.name,
        price: Number(v.price),
        sortOrder: v.sort_order,
      });
      variantsByItem.set(v.menu_item_id, list);
    }

    const optionsByGroup = new Map<string, CustomerModifierGroupView["options"]>();
    for (const opt of optionsRes.data ?? []) {
      const list = optionsByGroup.get(opt.modifier_group_id) ?? [];
      list.push({
        id: opt.id,
        name: opt.name,
        additionalPrice: Number(opt.additional_price),
        sortOrder: opt.sort_order,
      });
      optionsByGroup.set(opt.modifier_group_id, list);
    }

    const groupById = new Map<string, CustomerModifierGroupView>();
    for (const g of groupsRes.data ?? []) {
      const options = optionsByGroup.get(g.id) ?? [];
      if (options.length === 0) continue;
      groupById.set(g.id, {
        id: g.id,
        name: g.name,
        selectionType: g.selection_type as ModifierSelectionType,
        minSelections: g.min_selections,
        maxSelections: g.max_selections,
        isRequired: g.is_required,
        sortOrder: g.sort_order,
        options,
      });
    }

    const groupsByItem = new Map<string, CustomerModifierGroupView[]>();
    for (const link of linksRes.data ?? []) {
      const group = groupById.get(link.modifier_group_id);
      if (!group) continue;
      const list = groupsByItem.get(link.menu_item_id) ?? [];
      list.push(group);
      groupsByItem.set(link.menu_item_id, list);
    }

    const items: CustomerMenuItemView[] = [];
    for (const row of itemsRes.data ?? []) {
      if (!activeCategoryIds.has(row.category_id)) continue;
      if (unavailableItemIds.has(row.id)) continue;

      const pricingMode = row.pricing_mode as MenuPricingMode;
      const variants = variantsByItem.get(row.id) ?? [];
      if (pricingMode === "variant" && variants.length === 0) {
        continue;
      }

      const basePrice = Number(row.base_price);
      const displayPrice =
        pricingMode === "variant" ? Math.min(...variants.map((v) => v.price)) : basePrice;

      items.push({
        id: row.id,
        categoryId: row.category_id,
        name: row.name,
        shortDescription: row.short_description,
        description: row.description,
        imageUrl: row.image_url,
        pricingMode,
        basePrice,
        displayPrice,
        preparationTimeMinutes: row.preparation_time_minutes,
        dietaryLabels: (row.dietary_labels ?? []) as DietaryLabel[],
        sortOrder: row.sort_order,
        variants,
        modifierGroups: groupsByItem.get(row.id) ?? [],
      });
    }

    // Only keep categories that have at least 1 orderable item
    const categoryIdsWithItems = new Set(items.map((i) => i.categoryId));
    return {
      categories: categories.filter((c) => categoryIdsWithItems.has(c.id)),
      items,
    };
  },

  async getOrderableMenuSnapshot(
    restaurantId: string,
    branchId: string,
    menuItemIds: string[],
  ): Promise<Map<string, OrderableMenuItemRecord>> {
    const uniqueIds = Array.from(new Set(menuItemIds));
    if (uniqueIds.length === 0) return new Map();

    const [itemsRes, categoriesRes, availabilityRes, variantsRes, linksRes, groupsRes, optionsRes] =
      await Promise.all([
        supabaseAdmin
          .from("menu_items")
          .select(
            "id, restaurant_id, category_id, name, short_description, description, image_url, pricing_mode, base_price, preparation_time_minutes, dietary_labels, is_active, archived_at, sort_order",
          )
          .eq("restaurant_id", restaurantId)
          .in("id", uniqueIds),
        supabaseAdmin
          .from("menu_categories")
          .select("id, is_active, archived_at")
          .eq("restaurant_id", restaurantId),
        supabaseAdmin
          .from("branch_menu_item_availability")
          .select("menu_item_id, is_available")
          .eq("restaurant_id", restaurantId)
          .eq("branch_id", branchId)
          .in("menu_item_id", uniqueIds),
        supabaseAdmin
          .from("item_variants")
          .select("id, menu_item_id, name, price, is_active, archived_at, sort_order")
          .eq("restaurant_id", restaurantId)
          .in("menu_item_id", uniqueIds)
          .order("sort_order", { ascending: true }),
        supabaseAdmin
          .from("menu_item_modifier_groups")
          .select("menu_item_id, modifier_group_id, sort_order")
          .eq("restaurant_id", restaurantId)
          .in("menu_item_id", uniqueIds)
          .order("sort_order", { ascending: true }),
        supabaseAdmin
          .from("modifier_groups")
          .select(
            "id, name, selection_type, min_selections, max_selections, is_required, is_active, archived_at, sort_order",
          )
          .eq("restaurant_id", restaurantId),
        supabaseAdmin
          .from("modifier_options")
          .select("id, modifier_group_id, name, additional_price, is_active, sort_order")
          .eq("restaurant_id", restaurantId)
          .order("sort_order", { ascending: true }),
      ]);

    const categoryMap = new Map((categoriesRes.data ?? []).map((c) => [c.id, c]));
    const availabilityMap = new Map(
      (availabilityRes.data ?? []).map((a) => [a.menu_item_id, a.is_available]),
    );

    const variantsByItem = new Map<string, OrderableMenuItemRecord["variants"]>();
    for (const v of variantsRes.data ?? []) {
      const list = variantsByItem.get(v.menu_item_id) ?? [];
      list.push({
        id: v.id,
        name: v.name,
        price: Number(v.price),
        isActive: v.is_active,
        archivedAt: v.archived_at,
        sortOrder: v.sort_order,
      });
      variantsByItem.set(v.menu_item_id, list);
    }

    const optionsByGroup = new Map<
      string,
      OrderableMenuItemRecord["modifierGroups"][number]["options"]
    >();
    for (const opt of optionsRes.data ?? []) {
      const list = optionsByGroup.get(opt.modifier_group_id) ?? [];
      list.push({
        id: opt.id,
        name: opt.name,
        additionalPrice: Number(opt.additional_price),
        isActive: opt.is_active,
        sortOrder: opt.sort_order,
      });
      optionsByGroup.set(opt.modifier_group_id, list);
    }

    const groupMap = new Map(
      (groupsRes.data ?? []).map((g) => [
        g.id,
        {
          id: g.id,
          name: g.name,
          selectionType: g.selection_type as ModifierSelectionType,
          minSelections: g.min_selections,
          maxSelections: g.max_selections,
          isRequired: g.is_required,
          isActive: g.is_active,
          archivedAt: g.archived_at,
          sortOrder: g.sort_order,
          options: optionsByGroup.get(g.id) ?? [],
        },
      ]),
    );

    const groupsByItem = new Map<string, OrderableMenuItemRecord["modifierGroups"]>();
    for (const link of linksRes.data ?? []) {
      const group = groupMap.get(link.modifier_group_id);
      if (!group) continue;
      const list = groupsByItem.get(link.menu_item_id) ?? [];
      list.push(group);
      groupsByItem.set(link.menu_item_id, list);
    }

    const result = new Map<string, OrderableMenuItemRecord>();
    for (const row of itemsRes.data ?? []) {
      const cat = categoryMap.get(row.category_id);
      result.set(row.id, {
        id: row.id,
        restaurantId: row.restaurant_id,
        categoryId: row.category_id,
        categoryIsActive: cat?.is_active ?? false,
        categoryArchivedAt: cat?.archived_at ?? null,
        name: row.name,
        shortDescription: row.short_description,
        description: row.description,
        imageUrl: row.image_url,
        pricingMode: row.pricing_mode as MenuPricingMode,
        basePrice: Number(row.base_price),
        preparationTimeMinutes: row.preparation_time_minutes,
        dietaryLabels: (row.dietary_labels ?? []) as DietaryLabel[],
        isActive: row.is_active,
        archivedAt: row.archived_at,
        sortOrder: row.sort_order,
        branchAvailable: availabilityMap.get(row.id) ?? true,
        variants: variantsByItem.get(row.id) ?? [],
        modifierGroups: groupsByItem.get(row.id) ?? [],
      });
    }

    return result;
  },

  async createOrderAtomic(
    input: CreateOrderAtomicInput,
  ): Promise<{ orderId: string; deduplicated: boolean }> {
    const { data, error } = await supabaseAdmin.rpc("create_guest_order", {
      p_restaurant_id: input.restaurantId,
      p_branch_id: input.branchId,
      p_table_id: input.tableId,
      p_guest_session_id: input.guestSessionId,
      p_idempotency_key: input.idempotencyKey,
      p_order_number: input.orderNumber,
      p_payment_method: input.paymentMethod,
      p_subtotal: input.subtotal,
      p_tax_amount: input.taxAmount,
      p_service_charge: input.serviceCharge,
      p_total_amount: input.totalAmount,
      p_customer_note: input.customerNote,
      p_items: input.items as unknown as Json,
    });

    if (error) {
      throw new Error(`Failed to persist order: ${error.message}`);
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row || !row.order_id) {
      throw new Error("Order creation RPC did not return an order ID.");
    }

    return {
      orderId: row.order_id,
      deduplicated: Boolean(row.deduplicated),
    };
  },

  async findOrderConfirmationForSession(
    orderId: string,
    guestSessionId: string,
  ): Promise<OrderConfirmationView | null> {
    const { data, error } = await supabaseAdmin
      .from("orders")
      .select(
        "id, restaurant_id, branch_id, table_id, order_number, status, payment_method, payment_status, subtotal, tax_amount, service_charge, total_amount, customer_note, placed_at",
      )
      .eq("id", orderId)
      .eq("guest_session_id", guestSessionId)
      .maybeSingle();

    if (error || !data) return null;
    const hydrated = await hydrateOrderConfirmations([data]);
    return hydrated[0] ?? null;
  },

  async listOrdersForSession(guestSessionId: string): Promise<OrderConfirmationView[]> {
    const { data, error } = await supabaseAdmin
      .from("orders")
      .select(
        "id, restaurant_id, branch_id, table_id, order_number, status, payment_method, payment_status, subtotal, tax_amount, service_charge, total_amount, customer_note, placed_at",
      )
      .eq("guest_session_id", guestSessionId)
      .order("created_at", { ascending: false })
      .limit(20);

    if (error || !data) return [];
    return hydrateOrderConfirmations(data);
  },
};
