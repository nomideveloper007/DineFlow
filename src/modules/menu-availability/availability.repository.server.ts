import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { MenuPricingMode } from "@/types/domain";
import type {
  BranchMenuItemAvailabilityView,
  UpsertBranchAvailabilityResult,
} from "./availability.types";

export interface MenuAvailabilityRepository {
  findMenuItemState(menuItemId: string): Promise<{
    id: string;
    restaurantId: string;
    isActive: boolean;
    archivedAt: string | null;
  } | null>;
  listForBranch(restaurantId: string, branchId: string): Promise<BranchMenuItemAvailabilityView[]>;
  upsertAvailability(input: {
    restaurantId: string;
    branchId: string;
    menuItemId: string;
    isAvailable: boolean;
    unavailableReason: string | null;
    updatedBy: string;
  }): Promise<UpsertBranchAvailabilityResult>;
}

export const supabaseMenuAvailabilityRepository: MenuAvailabilityRepository = {
  async findMenuItemState(menuItemId: string) {
    const { data, error } = await supabaseAdmin
      .from("menu_items")
      .select("id, restaurant_id, is_active, archived_at")
      .eq("id", menuItemId)
      .maybeSingle();
    if (error || !data) return null;
    return {
      id: data.id,
      restaurantId: data.restaurant_id,
      isActive: data.is_active,
      archivedAt: data.archived_at,
    };
  },

  async listForBranch(
    restaurantId: string,
    branchId: string,
  ): Promise<BranchMenuItemAvailabilityView[]> {
    const [catsRes, itemsRes, availRes] = await Promise.all([
      supabaseAdmin.from("menu_categories").select("id, name").eq("restaurant_id", restaurantId),
      supabaseAdmin
        .from("menu_items")
        .select("id, category_id, name, image_url, pricing_mode, base_price, is_active")
        .eq("restaurant_id", restaurantId)
        .is("archived_at", null)
        .order("sort_order", { ascending: true }),
      supabaseAdmin
        .from("branch_menu_item_availability")
        .select("menu_item_id, is_available, unavailable_reason, updated_at")
        .eq("restaurant_id", restaurantId)
        .eq("branch_id", branchId),
    ]);

    if (itemsRes.error) throw itemsRes.error;

    const catMap = new Map((catsRes.data ?? []).map((c) => [c.id, c.name]));
    const availMap = new Map((availRes.data ?? []).map((a) => [a.menu_item_id, a]));

    return (itemsRes.data ?? []).map((item) => {
      const override = availMap.get(item.id);
      const branchOverrideAvailable = override ? override.is_available : true;
      const effectiveAvailable = item.is_active && branchOverrideAvailable;

      return {
        menuItemId: item.id,
        categoryId: item.category_id,
        categoryName: catMap.get(item.category_id) ?? "Uncategorized",
        itemName: item.name,
        imageUrl: item.image_url,
        pricingMode: item.pricing_mode as MenuPricingMode,
        basePrice: Number(item.base_price),
        restaurantItemActive: item.is_active,
        isAvailable: effectiveAvailable,
        branchOverrideAvailable,
        unavailableReason: item.is_active
          ? (override?.unavailable_reason ?? null)
          : "Disabled at restaurant menu level",
        updatedAt: override?.updated_at ?? null,
      };
    });
  },

  async upsertAvailability(input): Promise<UpsertBranchAvailabilityResult> {
    const { data, error } = await supabaseAdmin
      .from("branch_menu_item_availability")
      .upsert(
        {
          restaurant_id: input.restaurantId,
          branch_id: input.branchId,
          menu_item_id: input.menuItemId,
          is_available: input.isAvailable,
          unavailable_reason: input.isAvailable ? null : input.unavailableReason,
          updated_by: input.updatedBy,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "branch_id,menu_item_id" },
      )
      .select("branch_id, menu_item_id, is_available, unavailable_reason, updated_at")
      .single();

    if (error || !data) throw error ?? new Error("Failed to update branch availability.");
    return {
      branchId: data.branch_id,
      menuItemId: data.menu_item_id,
      isAvailable: data.is_available,
      unavailableReason: data.unavailable_reason,
      updatedAt: data.updated_at,
    };
  },
};
