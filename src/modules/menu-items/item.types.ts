import type { DietaryLabel, MenuPricingMode } from "@/types/domain";

export interface MenuItemVariantSummary {
  id: string;
  name: string;
  price: number;
  sku: string | null;
  sortOrder: number;
  isActive: boolean;
  archivedAt: string | null;
}

export interface MenuItemRecord {
  id: string;
  restaurantId: string;
  categoryId: string;
  categoryName: string;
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
  createdAt: string;
  updatedAt: string;
  variants: MenuItemVariantSummary[];
  modifierGroupIds: string[];
}

export interface MenuDashboardStats {
  totalCategories: number;
  activeCategories: number;
  totalItems: number;
  activeItems: number;
  inactiveItems: number;
  archivedItems: number;
  itemsWithVariants: number;
  totalModifierGroups: number;
  unavailableAtSelectedBranch: number;
}
