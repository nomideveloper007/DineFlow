import type { ModifierSelectionType } from "@/types/domain";

export interface ModifierOptionRecord {
  id: string;
  restaurantId: string;
  modifierGroupId: string;
  name: string;
  additionalPrice: number;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ModifierGroupRecord {
  id: string;
  restaurantId: string;
  name: string;
  selectionType: ModifierSelectionType;
  minSelections: number;
  maxSelections: number;
  isRequired: boolean;
  sortOrder: number;
  isActive: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  options: ModifierOptionRecord[];
  assignedItemCount: number;
}
