export interface ItemVariantRecord {
  id: string;
  restaurantId: string;
  menuItemId: string;
  name: string;
  price: number;
  sku: string | null;
  sortOrder: number;
  isActive: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
