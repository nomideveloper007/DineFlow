import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { NotFoundError } from "@/lib/errors/app-error";
import type { DietaryLabel, MenuPricingMode } from "@/types/domain";
import type { MenuDashboardStats, MenuItemRecord, MenuItemVariantSummary } from "./item.types";

export interface MenuItemRepository {
  findById(itemId: string): Promise<MenuItemRecord | null>;
  listByRestaurant(input: {
    restaurantId: string;
    categoryId?: string | undefined;
    search?: string | undefined;
    statusFilter: "all" | "active" | "inactive" | "archived";
  }): Promise<MenuItemRecord[]>;
  getDashboardStats(restaurantId: string, branchId?: string): Promise<MenuDashboardStats>;
  create(input: {
    restaurantId: string;
    categoryId: string;
    name: string;
    shortDescription: string | null;
    description: string | null;
    imageUrl: string | null;
    pricingMode: MenuPricingMode;
    basePrice: number;
    preparationTimeMinutes: number;
    dietaryLabels: DietaryLabel[];
    isActive: boolean;
    sortOrder: number;
    modifierGroupIds: string[];
  }): Promise<MenuItemRecord>;
  update(input: {
    itemId: string;
    restaurantId: string;
    categoryId: string;
    name: string;
    shortDescription: string | null;
    description: string | null;
    imageUrl: string | null;
    pricingMode: MenuPricingMode;
    basePrice: number;
    preparationTimeMinutes: number;
    dietaryLabels: DietaryLabel[];
    isActive: boolean;
    sortOrder: number;
    modifierGroupIds: string[];
  }): Promise<MenuItemRecord>;
  setArchived(itemId: string, archive: boolean): Promise<MenuItemRecord>;
  countActiveVariants(itemId: string): Promise<number>;
  verifyCategoryInRestaurant(categoryId: string, restaurantId: string): Promise<boolean>;
  verifyModifierGroupsInRestaurant(groupIds: string[], restaurantId: string): Promise<boolean>;
}

interface RawItemRow {
  id: string;
  restaurant_id: string;
  category_id: string;
  name: string;
  short_description: string | null;
  description: string | null;
  image_url: string | null;
  pricing_mode: string;
  base_price: number;
  preparation_time_minutes: number;
  dietary_labels: string[];
  is_active: boolean;
  archived_at: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

async function hydrateItems(restaurantId: string, rows: RawItemRow[]): Promise<MenuItemRecord[]> {
  if (rows.length === 0) return [];
  const itemIds = rows.map((r) => r.id);

  const [catsRes, variantsRes, linksRes] = await Promise.all([
    supabaseAdmin.from("menu_categories").select("id, name").eq("restaurant_id", restaurantId),
    supabaseAdmin
      .from("item_variants")
      .select("id, menu_item_id, name, price, sku, sort_order, is_active, archived_at")
      .in("menu_item_id", itemIds)
      .order("sort_order", { ascending: true }),
    supabaseAdmin
      .from("menu_item_modifier_groups")
      .select("menu_item_id, modifier_group_id, sort_order")
      .in("menu_item_id", itemIds)
      .order("sort_order", { ascending: true }),
  ]);

  const catMap = new Map((catsRes.data ?? []).map((c) => [c.id, c.name]));
  const variantsByItem = new Map<string, MenuItemVariantSummary[]>();
  for (const v of variantsRes.data ?? []) {
    const list = variantsByItem.get(v.menu_item_id) ?? [];
    list.push({
      id: v.id,
      name: v.name,
      price: Number(v.price),
      sku: v.sku,
      sortOrder: v.sort_order,
      isActive: v.is_active,
      archivedAt: v.archived_at,
    });
    variantsByItem.set(v.menu_item_id, list);
  }

  const groupsByItem = new Map<string, string[]>();
  for (const l of linksRes.data ?? []) {
    const list = groupsByItem.get(l.menu_item_id) ?? [];
    list.push(l.modifier_group_id);
    groupsByItem.set(l.menu_item_id, list);
  }

  return rows.map((row) => ({
    id: row.id,
    restaurantId: row.restaurant_id,
    categoryId: row.category_id,
    categoryName: catMap.get(row.category_id) ?? "Uncategorized",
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
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    variants: variantsByItem.get(row.id) ?? [],
    modifierGroupIds: groupsByItem.get(row.id) ?? [],
  }));
}

async function syncItemModifierGroups(
  restaurantId: string,
  itemId: string,
  modifierGroupIds: string[],
): Promise<void> {
  await supabaseAdmin
    .from("menu_item_modifier_groups")
    .delete()
    .eq("menu_item_id", itemId)
    .eq("restaurant_id", restaurantId);

  const uniqueIds = Array.from(new Set(modifierGroupIds));
  if (uniqueIds.length === 0) return;

  const { error } = await supabaseAdmin.from("menu_item_modifier_groups").insert(
    uniqueIds.map((groupId, idx) => ({
      restaurant_id: restaurantId,
      menu_item_id: itemId,
      modifier_group_id: groupId,
      sort_order: idx,
    })),
  );
  if (error) throw error;
}

export const supabaseMenuItemRepository: MenuItemRepository = {
  async findById(itemId: string): Promise<MenuItemRecord | null> {
    const { data, error } = await supabaseAdmin
      .from("menu_items")
      .select("*")
      .eq("id", itemId)
      .maybeSingle();

    if (error || !data) return null;
    const hydrated = await hydrateItems(data.restaurant_id, [data]);
    return hydrated[0] ?? null;
  },

  async listByRestaurant(input): Promise<MenuItemRecord[]> {
    let query = supabaseAdmin
      .from("menu_items")
      .select("*")
      .eq("restaurant_id", input.restaurantId)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (input.categoryId) {
      query = query.eq("category_id", input.categoryId);
    }

    if (input.statusFilter === "archived") {
      query = query.not("archived_at", "is", null);
    } else if (input.statusFilter === "active") {
      query = query.is("archived_at", null).eq("is_active", true);
    } else if (input.statusFilter === "inactive") {
      query = query.is("archived_at", null).eq("is_active", false);
    } else {
      query = query.is("archived_at", null);
    }

    const { data, error } = await query;
    if (error) throw error;

    const hydrated = await hydrateItems(input.restaurantId, data ?? []);
    const searchLower = input.search?.trim().toLowerCase();
    if (!searchLower) return hydrated;

    return hydrated.filter(
      (item) =>
        item.name.toLowerCase().includes(searchLower) ||
        (item.shortDescription?.toLowerCase().includes(searchLower) ?? false) ||
        item.categoryName.toLowerCase().includes(searchLower),
    );
  },

  async getDashboardStats(restaurantId: string, branchId?: string): Promise<MenuDashboardStats> {
    const [catsRes, itemsRes, groupsRes, availRes] = await Promise.all([
      supabaseAdmin
        .from("menu_categories")
        .select("id, is_active, archived_at")
        .eq("restaurant_id", restaurantId)
        .is("archived_at", null),
      supabaseAdmin
        .from("menu_items")
        .select("id, pricing_mode, is_active, archived_at")
        .eq("restaurant_id", restaurantId),
      supabaseAdmin
        .from("modifier_groups")
        .select("id", { count: "exact", head: true })
        .eq("restaurant_id", restaurantId)
        .is("archived_at", null),
      branchId
        ? supabaseAdmin
            .from("branch_menu_item_availability")
            .select("menu_item_id, is_available")
            .eq("restaurant_id", restaurantId)
            .eq("branch_id", branchId)
            .eq("is_available", false)
        : Promise.resolve({ data: [] as Array<{ menu_item_id: string; is_available: boolean }> }),
    ]);

    const cats = catsRes.data ?? [];
    const allItems = itemsRes.data ?? [];
    const nonArchived = allItems.filter((i) => !i.archived_at);
    const activeItems = nonArchived.filter((i) => i.is_active);
    const unavailableOverrideIds = new Set((availRes.data ?? []).map((a) => a.menu_item_id));
    const unavailableAtBranch = branchId
      ? nonArchived.filter((i) => !i.is_active || unavailableOverrideIds.has(i.id)).length
      : 0;

    return {
      totalCategories: cats.length,
      activeCategories: cats.filter((c) => c.is_active).length,
      totalItems: nonArchived.length,
      activeItems: activeItems.length,
      inactiveItems: nonArchived.length - activeItems.length,
      archivedItems: allItems.length - nonArchived.length,
      itemsWithVariants: nonArchived.filter((i) => i.pricing_mode === "variant").length,
      totalModifierGroups: groupsRes.count ?? 0,
      unavailableAtSelectedBranch: unavailableAtBranch,
    };
  },

  async create(input): Promise<MenuItemRecord> {
    const { data, error } = await supabaseAdmin
      .from("menu_items")
      .insert({
        restaurant_id: input.restaurantId,
        category_id: input.categoryId,
        name: input.name,
        short_description: input.shortDescription,
        description: input.description,
        image_url: input.imageUrl,
        pricing_mode: input.pricingMode,
        base_price: input.basePrice,
        preparation_time_minutes: input.preparationTimeMinutes,
        dietary_labels: input.dietaryLabels,
        is_active: input.isActive,
        sort_order: input.sortOrder,
      })
      .select("*")
      .single();

    if (error || !data) throw error ?? new Error("Failed to create menu item.");

    await syncItemModifierGroups(input.restaurantId, data.id, input.modifierGroupIds);
    const hydrated = await hydrateItems(input.restaurantId, [data]);
    if (!hydrated[0]) throw new Error("Failed to hydrate created menu item.");
    return hydrated[0];
  },

  async update(input): Promise<MenuItemRecord> {
    const { data, error } = await supabaseAdmin
      .from("menu_items")
      .update({
        category_id: input.categoryId,
        name: input.name,
        short_description: input.shortDescription,
        description: input.description,
        image_url: input.imageUrl,
        pricing_mode: input.pricingMode,
        base_price: input.basePrice,
        preparation_time_minutes: input.preparationTimeMinutes,
        dietary_labels: input.dietaryLabels,
        is_active: input.isActive,
        sort_order: input.sortOrder,
      })
      .eq("id", input.itemId)
      .eq("restaurant_id", input.restaurantId)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new NotFoundError("Menu item not found.");

    await syncItemModifierGroups(input.restaurantId, data.id, input.modifierGroupIds);
    const hydrated = await hydrateItems(input.restaurantId, [data]);
    if (!hydrated[0]) throw new Error("Failed to hydrate updated menu item.");
    return hydrated[0];
  },

  async setArchived(itemId: string, archive: boolean): Promise<MenuItemRecord> {
    const { data, error } = await supabaseAdmin
      .from("menu_items")
      .update({
        archived_at: archive ? new Date().toISOString() : null,
        ...(archive ? { is_active: false } : {}),
      })
      .eq("id", itemId)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new NotFoundError("Menu item not found.");

    const hydrated = await hydrateItems(data.restaurant_id, [data]);
    if (!hydrated[0]) throw new Error("Failed to hydrate menu item.");
    return hydrated[0];
  },

  async countActiveVariants(itemId: string): Promise<number> {
    const { count } = await supabaseAdmin
      .from("item_variants")
      .select("id", { count: "exact", head: true })
      .eq("menu_item_id", itemId)
      .eq("is_active", true)
      .is("archived_at", null);
    return count ?? 0;
  },

  async verifyCategoryInRestaurant(categoryId: string, restaurantId: string): Promise<boolean> {
    const { data } = await supabaseAdmin
      .from("menu_categories")
      .select("id")
      .eq("id", categoryId)
      .eq("restaurant_id", restaurantId)
      .is("archived_at", null)
      .maybeSingle();
    return Boolean(data?.id);
  },

  async verifyModifierGroupsInRestaurant(
    groupIds: string[],
    restaurantId: string,
  ): Promise<boolean> {
    const uniqueIds = Array.from(new Set(groupIds));
    if (uniqueIds.length === 0) return true;
    const { count } = await supabaseAdmin
      .from("modifier_groups")
      .select("id", { count: "exact", head: true })
      .eq("restaurant_id", restaurantId)
      .is("archived_at", null)
      .in("id", uniqueIds);
    return (count ?? 0) === uniqueIds.length;
  },
};
