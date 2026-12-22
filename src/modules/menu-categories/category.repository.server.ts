import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ConflictError, NotFoundError } from "@/lib/errors/app-error";
import type { MenuCategoryRecord, MenuCategoryWithCount } from "./category.types";

export interface MenuCategoryRepository {
  findById(categoryId: string): Promise<MenuCategoryRecord | null>;
  listByRestaurant(input: {
    restaurantId: string;
    search?: string | undefined;
    includeArchived?: boolean | undefined;
  }): Promise<MenuCategoryWithCount[]>;
  create(input: {
    restaurantId: string;
    name: string;
    description: string | null;
    imageUrl: string | null;
    sortOrder: number;
    isActive: boolean;
  }): Promise<MenuCategoryRecord>;
  update(input: {
    categoryId: string;
    name: string;
    description: string | null;
    imageUrl: string | null;
    sortOrder: number;
    isActive: boolean;
  }): Promise<MenuCategoryRecord>;
  reorder(restaurantId: string, orderedCategoryIds: string[]): Promise<void>;
  removeAtomic(input: {
    actorId: string;
    categoryId: string;
    targetCategoryId?: string | undefined;
    mode: "archive" | "delete";
  }): Promise<{ categoryId: string; mode: "archive" | "delete"; movedItemsCount: number }>;
}

interface RawCategoryRow {
  id: string;
  restaurant_id: string;
  name: string;
  description: string | null;
  image_url: string | null;
  sort_order: number;
  is_active: boolean;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapCategory(row: RawCategoryRow): MenuCategoryRecord {
  return {
    id: row.id,
    restaurantId: row.restaurant_id,
    name: row.name,
    description: row.description,
    imageUrl: row.image_url,
    sortOrder: row.sort_order,
    isActive: row.is_active,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const supabaseMenuCategoryRepository: MenuCategoryRepository = {
  async findById(categoryId: string): Promise<MenuCategoryRecord | null> {
    const { data, error } = await supabaseAdmin
      .from("menu_categories")
      .select(
        "id, restaurant_id, name, description, image_url, sort_order, is_active, archived_at, created_at, updated_at",
      )
      .eq("id", categoryId)
      .maybeSingle();

    if (error || !data) return null;
    return mapCategory(data);
  },

  async listByRestaurant(input): Promise<MenuCategoryWithCount[]> {
    let query = supabaseAdmin
      .from("menu_categories")
      .select(
        "id, restaurant_id, name, description, image_url, sort_order, is_active, archived_at, created_at, updated_at",
      )
      .eq("restaurant_id", input.restaurantId)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (!input.includeArchived) {
      query = query.is("archived_at", null);
    }

    const [catRes, itemsRes] = await Promise.all([
      query,
      supabaseAdmin
        .from("menu_items")
        .select("category_id, is_active, archived_at")
        .eq("restaurant_id", input.restaurantId)
        .is("archived_at", null),
    ]);

    if (catRes.error) throw catRes.error;

    const counts = new Map<string, { total: number; active: number }>();
    for (const item of itemsRes.data ?? []) {
      const entry = counts.get(item.category_id) ?? { total: 0, active: 0 };
      entry.total += 1;
      if (item.is_active) entry.active += 1;
      counts.set(item.category_id, entry);
    }

    const searchLower = input.search?.trim().toLowerCase();
    return (catRes.data ?? [])
      .filter((c) => {
        if (!searchLower) return true;
        return (
          c.name.toLowerCase().includes(searchLower) ||
          (c.description?.toLowerCase().includes(searchLower) ?? false)
        );
      })
      .map((row) => {
        const c = counts.get(row.id);
        return {
          ...mapCategory(row),
          itemCount: c?.total ?? 0,
          activeItemCount: c?.active ?? 0,
        };
      });
  },

  async create(input): Promise<MenuCategoryRecord> {
    const { data, error } = await supabaseAdmin
      .from("menu_categories")
      .insert({
        restaurant_id: input.restaurantId,
        name: input.name,
        description: input.description,
        image_url: input.imageUrl,
        sort_order: input.sortOrder,
        is_active: input.isActive,
      })
      .select(
        "id, restaurant_id, name, description, image_url, sort_order, is_active, archived_at, created_at, updated_at",
      )
      .single();

    if (error || !data) {
      if (error?.code === "23505") {
        throw new ConflictError(`Category "${input.name}" already exists in this restaurant.`);
      }
      throw error ?? new Error("Failed to create menu category.");
    }
    return mapCategory(data);
  },

  async update(input): Promise<MenuCategoryRecord> {
    const { data, error } = await supabaseAdmin
      .from("menu_categories")
      .update({
        name: input.name,
        description: input.description,
        image_url: input.imageUrl,
        sort_order: input.sortOrder,
        is_active: input.isActive,
      })
      .eq("id", input.categoryId)
      .select(
        "id, restaurant_id, name, description, image_url, sort_order, is_active, archived_at, created_at, updated_at",
      )
      .maybeSingle();

    if (error) {
      if (error.code === "23505") {
        throw new ConflictError(`Category "${input.name}" already exists in this restaurant.`);
      }
      throw error;
    }
    if (!data) throw new NotFoundError("Menu category not found.");
    return mapCategory(data);
  },

  async reorder(restaurantId: string, orderedCategoryIds: string[]): Promise<void> {
    await Promise.all(
      orderedCategoryIds.map((id, index) =>
        supabaseAdmin
          .from("menu_categories")
          .update({ sort_order: index })
          .eq("id", id)
          .eq("restaurant_id", restaurantId),
      ),
    );
  },

  async removeAtomic(input) {
    const { data, error } = await supabaseAdmin.rpc("remove_menu_category", {
      p_actor_id: input.actorId,
      p_category_id: input.categoryId,
      p_target_category_id: input.targetCategoryId ?? null,
      p_mode: input.mode,
    });
    if (error || !data || typeof data !== "object") {
      throw error ?? new Error("Failed to remove menu category.");
    }
    const row = data as Record<string, unknown>;
    return {
      categoryId: String(row["category_id"]),
      mode: String(row["mode"]) as "archive" | "delete",
      movedItemsCount: Number(row["moved_items_count"] ?? 0),
    };
  },
};
