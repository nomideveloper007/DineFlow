import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ConflictError, NotFoundError } from "@/lib/errors/app-error";
import type { ModifierSelectionType } from "@/types/domain";
import type { ModifierGroupRecord, ModifierOptionRecord } from "./modifier.types";

export interface ModifierRepository {
  findGroupById(groupId: string): Promise<ModifierGroupRecord | null>;
  findOptionById(optionId: string): Promise<ModifierOptionRecord | null>;
  listGroupsByRestaurant(restaurantId: string): Promise<ModifierGroupRecord[]>;
  createGroup(input: {
    restaurantId: string;
    name: string;
    selectionType: ModifierSelectionType;
    minSelections: number;
    maxSelections: number;
    isRequired: boolean;
    sortOrder: number;
    isActive: boolean;
  }): Promise<ModifierGroupRecord>;
  updateGroup(input: {
    groupId: string;
    name: string;
    selectionType: ModifierSelectionType;
    minSelections: number;
    maxSelections: number;
    isRequired: boolean;
    sortOrder: number;
    isActive: boolean;
  }): Promise<ModifierGroupRecord>;
  archiveGroup(groupId: string): Promise<void>;
  createOption(input: {
    restaurantId: string;
    modifierGroupId: string;
    name: string;
    additionalPrice: number;
    isActive: boolean;
    sortOrder: number;
  }): Promise<ModifierOptionRecord>;
  updateOption(input: {
    optionId: string;
    name: string;
    additionalPrice: number;
    isActive: boolean;
    sortOrder: number;
  }): Promise<ModifierOptionRecord>;
  deleteOption(optionId: string): Promise<void>;
}

interface RawOptionRow {
  id: string;
  restaurant_id: string;
  modifier_group_id: string;
  name: string;
  additional_price: number;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

function mapOption(row: RawOptionRow): ModifierOptionRecord {
  return {
    id: row.id,
    restaurantId: row.restaurant_id,
    modifierGroupId: row.modifier_group_id,
    name: row.name,
    additionalPrice: Number(row.additional_price),
    isActive: row.is_active,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const supabaseModifierRepository: ModifierRepository = {
  async findGroupById(groupId: string): Promise<ModifierGroupRecord | null> {
    const { data, error } = await supabaseAdmin
      .from("modifier_groups")
      .select("*")
      .eq("id", groupId)
      .maybeSingle();
    if (error || !data) return null;

    const [optsRes, linksCountRes] = await Promise.all([
      supabaseAdmin
        .from("modifier_options")
        .select("*")
        .eq("modifier_group_id", groupId)
        .order("sort_order", { ascending: true }),
      supabaseAdmin
        .from("menu_item_modifier_groups")
        .select("id", { count: "exact", head: true })
        .eq("modifier_group_id", groupId),
    ]);

    return {
      id: data.id,
      restaurantId: data.restaurant_id,
      name: data.name,
      selectionType: data.selection_type as ModifierSelectionType,
      minSelections: data.min_selections,
      maxSelections: data.max_selections,
      isRequired: data.is_required,
      sortOrder: data.sort_order,
      isActive: data.is_active,
      archivedAt: data.archived_at,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
      options: (optsRes.data ?? []).map(mapOption),
      assignedItemCount: linksCountRes.count ?? 0,
    };
  },

  async findOptionById(optionId: string): Promise<ModifierOptionRecord | null> {
    const { data, error } = await supabaseAdmin
      .from("modifier_options")
      .select("*")
      .eq("id", optionId)
      .maybeSingle();
    if (error || !data) return null;
    return mapOption(data);
  },

  async listGroupsByRestaurant(restaurantId: string): Promise<ModifierGroupRecord[]> {
    const [groupsRes, optsRes, linksRes] = await Promise.all([
      supabaseAdmin
        .from("modifier_groups")
        .select("*")
        .eq("restaurant_id", restaurantId)
        .is("archived_at", null)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabaseAdmin
        .from("modifier_options")
        .select("*")
        .eq("restaurant_id", restaurantId)
        .order("sort_order", { ascending: true }),
      supabaseAdmin
        .from("menu_item_modifier_groups")
        .select("modifier_group_id")
        .eq("restaurant_id", restaurantId),
    ]);

    if (groupsRes.error) throw groupsRes.error;

    const optsByGroup = new Map<string, ModifierOptionRecord[]>();
    for (const o of optsRes.data ?? []) {
      const list = optsByGroup.get(o.modifier_group_id) ?? [];
      list.push(mapOption(o));
      optsByGroup.set(o.modifier_group_id, list);
    }

    const linkCounts = new Map<string, number>();
    for (const l of linksRes.data ?? []) {
      linkCounts.set(l.modifier_group_id, (linkCounts.get(l.modifier_group_id) ?? 0) + 1);
    }

    return (groupsRes.data ?? []).map((g) => ({
      id: g.id,
      restaurantId: g.restaurant_id,
      name: g.name,
      selectionType: g.selection_type as ModifierSelectionType,
      minSelections: g.min_selections,
      maxSelections: g.max_selections,
      isRequired: g.is_required,
      sortOrder: g.sort_order,
      isActive: g.is_active,
      archivedAt: g.archived_at,
      createdAt: g.created_at,
      updatedAt: g.updated_at,
      options: optsByGroup.get(g.id) ?? [],
      assignedItemCount: linkCounts.get(g.id) ?? 0,
    }));
  },

  async createGroup(input): Promise<ModifierGroupRecord> {
    const { data, error } = await supabaseAdmin
      .from("modifier_groups")
      .insert({
        restaurant_id: input.restaurantId,
        name: input.name,
        selection_type: input.selectionType,
        min_selections: input.minSelections,
        max_selections: input.maxSelections,
        is_required: input.isRequired,
        sort_order: input.sortOrder,
        is_active: input.isActive,
      })
      .select("*")
      .single();

    if (error || !data) throw error ?? new Error("Failed to create modifier group.");

    return {
      id: data.id,
      restaurantId: data.restaurant_id,
      name: data.name,
      selectionType: data.selection_type as ModifierSelectionType,
      minSelections: data.min_selections,
      maxSelections: data.max_selections,
      isRequired: data.is_required,
      sortOrder: data.sort_order,
      isActive: data.is_active,
      archivedAt: data.archived_at,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
      options: [],
      assignedItemCount: 0,
    };
  },

  async updateGroup(input): Promise<ModifierGroupRecord> {
    const { data, error } = await supabaseAdmin
      .from("modifier_groups")
      .update({
        name: input.name,
        selection_type: input.selectionType,
        min_selections: input.minSelections,
        max_selections: input.maxSelections,
        is_required: input.isRequired,
        sort_order: input.sortOrder,
        is_active: input.isActive,
      })
      .eq("id", input.groupId)
      .select("id")
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new NotFoundError("Modifier group not found.");
    const hydrated = await this.findGroupById(data.id);
    if (!hydrated) throw new NotFoundError("Modifier group not found.");
    return hydrated;
  },

  async archiveGroup(groupId: string): Promise<void> {
    const { error } = await supabaseAdmin
      .from("modifier_groups")
      .update({ is_active: false, archived_at: new Date().toISOString() })
      .eq("id", groupId);
    if (error) throw error;
  },

  async createOption(input): Promise<ModifierOptionRecord> {
    const { data, error } = await supabaseAdmin
      .from("modifier_options")
      .insert({
        restaurant_id: input.restaurantId,
        modifier_group_id: input.modifierGroupId,
        name: input.name,
        additional_price: input.additionalPrice,
        is_active: input.isActive,
        sort_order: input.sortOrder,
      })
      .select("*")
      .single();

    if (error || !data) {
      if (error?.code === "23505") {
        throw new ConflictError(`An active option named "${input.name}" already exists.`);
      }
      throw error ?? new Error("Failed to create modifier option.");
    }
    return mapOption(data);
  },

  async updateOption(input): Promise<ModifierOptionRecord> {
    const { data, error } = await supabaseAdmin
      .from("modifier_options")
      .update({
        name: input.name,
        additional_price: input.additionalPrice,
        is_active: input.isActive,
        sort_order: input.sortOrder,
      })
      .eq("id", input.optionId)
      .select("*")
      .maybeSingle();

    if (error) {
      if (error.code === "23505") {
        throw new ConflictError(`An active option named "${input.name}" already exists.`);
      }
      throw error;
    }
    if (!data) throw new NotFoundError("Modifier option not found.");
    return mapOption(data);
  },

  async deleteOption(optionId: string): Promise<void> {
    const { error } = await supabaseAdmin.from("modifier_options").delete().eq("id", optionId);
    if (error) throw error;
  },
};
