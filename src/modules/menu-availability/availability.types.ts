import type { MenuPricingMode } from "@/types/domain";

export interface BranchMenuItemAvailabilityView {
  menuItemId: string;
  categoryId: string;
  categoryName: string;
  itemName: string;
  imageUrl: string | null;
  pricingMode: MenuPricingMode;
  basePrice: number;
  restaurantItemActive: boolean;
  /**
   * Effective availability at this branch: always false when restaurantItemActive is false.
   */
  isAvailable: boolean;
  branchOverrideAvailable: boolean;
  unavailableReason: string | null;
  updatedAt: string | null;
}

export interface UpsertBranchAvailabilityResult {
  branchId: string;
  menuItemId: string;
  isAvailable: boolean;
  unavailableReason: string | null;
  updatedAt: string;
}
