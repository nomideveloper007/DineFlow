export interface MenuCategoryRecord {
  id: string;
  restaurantId: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MenuCategoryWithCount extends MenuCategoryRecord {
  itemCount: number;
  activeItemCount: number;
}
