import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ConflictError, NotFoundError } from "@/lib/errors/app-error";
import type { ItemVariantRecord } from "./variant.types";

export interface ItemVariantRepository {
  findById(variantId: string): Promise<ItemVariantRecord | null>;
  findMenuItemOwnership(
    menuItemId: string,
  ): Promise<{ id: string; restaurantId: string; archivedAt: string | null } | null>;
  listByMenuItem(menuItemId: string): Promise<ItemVariantRecord[]>;
  create(input: {
    restaurantId: string;
    menuItemId: string;
    name: string;
    price: number;
    sku: string | null;
    sortOrder: number;
    isActive: boolean;
  }): Promise<ItemVariantRecord>;
  update(input: {
    variantId: string;
    name: string;
    price: number;
    sku: string | null;
    sortOrder: number;
    isActive: boolean;
  }): Promise<ItemVariantRecord>;
  archive(variantId: string): Promise<ItemVariantRecord>;
}

interface RawVariantRow {
  id: string;
  restaurant_id: string;
  menu_item_id: string;
  name: string;
  price: number;
  sku: string | null;
  sort_order: number;
  is_active: boolean;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapVariant(row: RawVariantRow): ItemVariantRecord {
  return {
    id: row.id,
    restaurantId: row.restaurant_id,
    menuItemId: row.menu_item_id,
    name: row.name,
    price: Number(row.price),
    sku: row.sku,
    sortOrder: row.sort_order,
    isActive: row.is_active,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const supabaseItemVariantRepository: ItemVariantRepository = {
  async findById(variantId: string): Promise<ItemVariantRecord | null> {
    const { data, error } = await supabaseAdmin
      .from("item_variants")
      .select("*")
      .eq("id", variantId)
      .maybeSingle();
    if (error || !data) return null;
    return mapVariant(data);
  },

  async findMenuItemOwnership(menuItemId: string) {
    const { data, error } = await supabaseAdmin
      .from("menu_items")
      .select("id, restaurant_id, archived_at")
      .eq("id", menuItemId)
      .maybeSingle();
    if (error || !data) return null;
    return { id: data.id, restaurantId: data.restaurant_id, archivedAt: data.archived_at };
  },

  async listByMenuItem(menuItemId: string): Promise<ItemVariantRecord[]> {
    const { data, error } = await supabaseAdmin
      .from("item_variants")
      .select("*")
      .eq("menu_item_id", menuItemId)
      .is("archived_at", null)
      .order("sort_order", { ascending: true });
    if (error) throw error;
    return (data ?? []).map(mapVariant);
  },

  async create(input): Promise<ItemVariantRecord> {
    const { data, error } = await supabaseAdmin
      .from("item_variants")
      .insert({
        restaurant_id: input.restaurantId,
        menu_item_id: input.menuItemId,
        name: input.name,
        price: input.price,
        sku: input.sku,
        sort_order: input.sortOrder,
        is_active: input.isActive,
      })
      .select("*")
      .single();

    if (error || !data) {
      if (error?.code === "23505") {
        throw new ConflictError(`An active variant named "${input.name}" already exists.`);
      }
      throw error ?? new Error("Failed to create item variant.");
    }
    return mapVariant(data);
  },

  async update(input): Promise<ItemVariantRecord> {
    const { data, error } = await supabaseAdmin
      .from("item_variants")
      .update({
        name: input.name,
        price: input.price,
        sku: input.sku,
        sort_order: input.sortOrder,
        is_active: input.isActive,
      })
      .eq("id", input.variantId)
      .select("*")
      .maybeSingle();

    if (error) {
      if (error.code === "23505") {
        throw new ConflictError(`An active variant named "${input.name}" already exists.`);
      }
      throw error;
    }
    if (!data) throw new NotFoundError("Item variant not found.");
    return mapVariant(data);
  },

  async archive(variantId: string): Promise<ItemVariantRecord> {
    const { data, error } = await supabaseAdmin
      .from("item_variants")
      .update({ is_active: false, archived_at: new Date().toISOString() })
      .eq("id", variantId)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new NotFoundError("Item variant not found.");
    return mapVariant(data);
  },
};
