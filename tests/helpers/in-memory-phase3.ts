import { randomUUID } from "node:crypto";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors/app-error";
import type { ItemVariantRepository } from "@/modules/item-variants/variant.repository.server";
import type { ItemVariantRecord } from "@/modules/item-variants/variant.types";
import type { MenuAvailabilityRepository } from "@/modules/menu-availability/availability.repository.server";
import type { BranchMenuItemAvailabilityView } from "@/modules/menu-availability/availability.types";
import type { MenuCategoryRepository } from "@/modules/menu-categories/category.repository.server";
import type {
  MenuCategoryRecord,
  MenuCategoryWithCount,
} from "@/modules/menu-categories/category.types";
import type { MenuImageStorageAdapter } from "@/modules/menu-images/image.service.server";
import { MENU_IMAGE_BUCKET } from "@/modules/menu-images/image.types";
import type { MenuItemRepository } from "@/modules/menu-items/item.repository.server";
import type { MenuDashboardStats, MenuItemRecord } from "@/modules/menu-items/item.types";
import type { ModifierRepository } from "@/modules/modifiers/modifier.repository.server";
import type { ModifierGroupRecord, ModifierOptionRecord } from "@/modules/modifiers/modifier.types";
import type { DietaryLabel, MenuPricingMode } from "@/types/domain";
import { InMemoryDineFlowHarness } from "./in-memory-platform";

interface StoredItem {
  id: string;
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
  archivedAt: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  modifierGroupIds: string[];
}

interface StoredAvailability {
  restaurantId: string;
  branchId: string;
  menuItemId: string;
  isAvailable: boolean;
  unavailableReason: string | null;
  updatedAt: string;
  updatedBy: string;
}

export class InMemoryPhase3Harness {
  public readonly base: InMemoryDineFlowHarness;
  public readonly categories = new Map<string, MenuCategoryRecord>();
  public readonly items = new Map<string, StoredItem>();
  public readonly variants = new Map<string, ItemVariantRecord>();
  public readonly modifierGroups = new Map<
    string,
    Omit<ModifierGroupRecord, "options" | "assignedItemCount">
  >();
  public readonly modifierOptions = new Map<string, ModifierOptionRecord>();
  public readonly availabilities = new Map<string, StoredAvailability>();
  public readonly storedImages = new Map<string, Uint8Array>();

  constructor(base = new InMemoryDineFlowHarness()) {
    this.base = base;
  }

  private hydrateItem(raw: StoredItem): MenuItemRecord {
    const cat = this.categories.get(raw.categoryId);
    const variants = Array.from(this.variants.values())
      .filter((v) => v.menuItemId === raw.id)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((v) => ({
        id: v.id,
        name: v.name,
        price: v.price,
        sku: v.sku,
        sortOrder: v.sortOrder,
        isActive: v.isActive,
        archivedAt: v.archivedAt,
      }));
    return {
      ...raw,
      categoryName: cat?.name ?? "Uncategorized",
      variants,
    };
  }

  public readonly categoryRepo: MenuCategoryRepository = {
    findById: async (id) => this.categories.get(id) ?? null,

    listByRestaurant: async (input): Promise<MenuCategoryWithCount[]> => {
      const searchLower = input.search?.trim().toLowerCase();
      return Array.from(this.categories.values())
        .filter((c) => {
          if (c.restaurantId !== input.restaurantId) return false;
          if (!input.includeArchived && c.archivedAt) return false;
          if (searchLower && !c.name.toLowerCase().includes(searchLower)) return false;
          return true;
        })
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((c) => {
          const items = Array.from(this.items.values()).filter(
            (i) => i.categoryId === c.id && !i.archivedAt,
          );
          return {
            ...c,
            itemCount: items.length,
            activeItemCount: items.filter((i) => i.isActive).length,
          };
        });
    },

    create: async (input) => {
      const normalized = input.name.trim().toLowerCase();
      for (const c of this.categories.values()) {
        if (
          c.restaurantId === input.restaurantId &&
          !c.archivedAt &&
          c.name.trim().toLowerCase() === normalized
        ) {
          throw new ConflictError(`Category "${input.name}" already exists.`);
        }
      }
      const now = new Date().toISOString();
      const rec: MenuCategoryRecord = {
        id: randomUUID(),
        restaurantId: input.restaurantId,
        name: input.name,
        description: input.description,
        imageUrl: input.imageUrl,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
        archivedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      this.categories.set(rec.id, rec);
      return rec;
    },

    update: async (input) => {
      const cur = this.categories.get(input.categoryId);
      if (!cur) throw new NotFoundError("Category not found.");
      const updated: MenuCategoryRecord = {
        ...cur,
        name: input.name,
        description: input.description,
        imageUrl: input.imageUrl,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
        updatedAt: new Date().toISOString(),
      };
      this.categories.set(updated.id, updated);
      return updated;
    },

    reorder: async (restaurantId, orderedIds) => {
      orderedIds.forEach((id, idx) => {
        const cat = this.categories.get(id);
        if (cat && cat.restaurantId === restaurantId) {
          cat.sortOrder = idx;
        }
      });
    },

    removeAtomic: async (input) => {
      const cat = this.categories.get(input.categoryId);
      if (!cat) throw new NotFoundError("Category not found.");

      let movedItemsCount = 0;
      if (input.targetCategoryId) {
        for (const item of this.items.values()) {
          if (item.categoryId === cat.id && item.restaurantId === cat.restaurantId) {
            item.categoryId = input.targetCategoryId;
            movedItemsCount += 1;
          }
        }
      }

      const activeItems = Array.from(this.items.values()).filter(
        (i) => i.categoryId === cat.id && i.isActive && !i.archivedAt,
      );
      if (activeItems.length > 0) {
        throw new ValidationError(
          `Cannot remove category containing ${activeItems.length} active item(s).`,
        );
      }

      if (input.mode === "delete") {
        const anyItems = Array.from(this.items.values()).filter((i) => i.categoryId === cat.id);
        if (anyItems.length > 0) {
          throw new ValidationError("Category still has archived items attached.");
        }
        this.categories.delete(cat.id);
      } else {
        cat.isActive = false;
        cat.archivedAt = new Date().toISOString();
      }

      return { categoryId: cat.id, mode: input.mode, movedItemsCount };
    },
  };

  public readonly itemRepo: MenuItemRepository = {
    findById: async (id) => {
      const raw = this.items.get(id);
      return raw ? this.hydrateItem(raw) : null;
    },

    listByRestaurant: async (input) => {
      const searchLower = input.search?.trim().toLowerCase();
      return Array.from(this.items.values())
        .filter((i) => {
          if (i.restaurantId !== input.restaurantId) return false;
          if (input.categoryId && i.categoryId !== input.categoryId) return false;
          if (input.statusFilter === "archived") return Boolean(i.archivedAt);
          if (i.archivedAt) return false;
          if (input.statusFilter === "active") return i.isActive;
          if (input.statusFilter === "inactive") return !i.isActive;
          return true;
        })
        .map((i) => this.hydrateItem(i))
        .filter((i) => !searchLower || i.name.toLowerCase().includes(searchLower));
    },

    getDashboardStats: async (restaurantId, branchId): Promise<MenuDashboardStats> => {
      const cats = Array.from(this.categories.values()).filter(
        (c) => c.restaurantId === restaurantId && !c.archivedAt,
      );
      const allItems = Array.from(this.items.values()).filter(
        (i) => i.restaurantId === restaurantId,
      );
      const nonArchived = allItems.filter((i) => !i.archivedAt);
      const activeItems = nonArchived.filter((i) => i.isActive);
      const groups = Array.from(this.modifierGroups.values()).filter(
        (g) => g.restaurantId === restaurantId && !g.archivedAt,
      );
      const unavailableAtSelectedBranch = branchId
        ? nonArchived.filter((i) => {
            if (!i.isActive) return true;
            const ov = this.availabilities.get(`${branchId}:${i.id}`);
            return ov ? !ov.isAvailable : false;
          }).length
        : 0;

      return {
        totalCategories: cats.length,
        activeCategories: cats.filter((c) => c.isActive).length,
        totalItems: nonArchived.length,
        activeItems: activeItems.length,
        inactiveItems: nonArchived.length - activeItems.length,
        archivedItems: allItems.length - nonArchived.length,
        itemsWithVariants: nonArchived.filter((i) => i.pricingMode === "variant").length,
        totalModifierGroups: groups.length,
        unavailableAtSelectedBranch,
      };
    },

    create: async (input) => {
      const now = new Date().toISOString();
      const raw: StoredItem = {
        id: randomUUID(),
        ...input,
        archivedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      this.items.set(raw.id, raw);
      return this.hydrateItem(raw);
    },

    update: async (input) => {
      const cur = this.items.get(input.itemId);
      if (!cur || cur.restaurantId !== input.restaurantId) {
        throw new NotFoundError("Menu item not found.");
      }
      const updated: StoredItem = {
        ...cur,
        categoryId: input.categoryId,
        name: input.name,
        shortDescription: input.shortDescription,
        description: input.description,
        imageUrl: input.imageUrl,
        pricingMode: input.pricingMode,
        basePrice: input.basePrice,
        preparationTimeMinutes: input.preparationTimeMinutes,
        dietaryLabels: input.dietaryLabels,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
        modifierGroupIds: input.modifierGroupIds,
        updatedAt: new Date().toISOString(),
      };
      this.items.set(updated.id, updated);
      return this.hydrateItem(updated);
    },

    setArchived: async (itemId, archive) => {
      const cur = this.items.get(itemId);
      if (!cur) throw new NotFoundError("Menu item not found.");
      cur.archivedAt = archive ? new Date().toISOString() : null;
      if (archive) cur.isActive = false;
      return this.hydrateItem(cur);
    },

    countActiveVariants: async (itemId) =>
      Array.from(this.variants.values()).filter(
        (v) => v.menuItemId === itemId && v.isActive && !v.archivedAt,
      ).length,

    verifyCategoryInRestaurant: async (categoryId, restaurantId) => {
      const cat = this.categories.get(categoryId);
      return Boolean(cat && cat.restaurantId === restaurantId && !cat.archivedAt);
    },

    verifyModifierGroupsInRestaurant: async (groupIds, restaurantId) =>
      groupIds.every((id) => {
        const g = this.modifierGroups.get(id);
        return Boolean(g && g.restaurantId === restaurantId && !g.archivedAt);
      }),
  };

  public readonly variantRepo: ItemVariantRepository = {
    findById: async (id) => this.variants.get(id) ?? null,

    findMenuItemOwnership: async (menuItemId) => {
      const item = this.items.get(menuItemId);
      if (!item) return null;
      return { id: item.id, restaurantId: item.restaurantId, archivedAt: item.archivedAt };
    },

    listByMenuItem: async (menuItemId) =>
      Array.from(this.variants.values()).filter(
        (v) => v.menuItemId === menuItemId && !v.archivedAt,
      ),

    create: async (input) => {
      const norm = input.name.trim().toLowerCase();
      for (const v of this.variants.values()) {
        if (
          v.menuItemId === input.menuItemId &&
          v.isActive &&
          !v.archivedAt &&
          v.name.trim().toLowerCase() === norm
        ) {
          throw new ConflictError(`An active variant named "${input.name}" already exists.`);
        }
      }
      const now = new Date().toISOString();
      const rec: ItemVariantRecord = {
        id: randomUUID(),
        ...input,
        archivedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      this.variants.set(rec.id, rec);
      return rec;
    },

    update: async (input) => {
      const cur = this.variants.get(input.variantId);
      if (!cur) throw new NotFoundError("Variant not found.");
      const updated: ItemVariantRecord = { ...cur, ...input, updatedAt: new Date().toISOString() };
      this.variants.set(updated.id, updated);
      return updated;
    },

    archive: async (variantId) => {
      const cur = this.variants.get(variantId);
      if (!cur) throw new NotFoundError("Variant not found.");
      cur.isActive = false;
      cur.archivedAt = new Date().toISOString();
      return cur;
    },
  };

  public readonly modifierRepo: ModifierRepository = {
    findGroupById: async (groupId) => {
      const g = this.modifierGroups.get(groupId);
      if (!g) return null;
      const options = Array.from(this.modifierOptions.values()).filter(
        (o) => o.modifierGroupId === groupId,
      );
      const assignedItemCount = Array.from(this.items.values()).filter((i) =>
        i.modifierGroupIds.includes(groupId),
      ).length;
      return { ...g, options, assignedItemCount };
    },

    findOptionById: async (optionId) => this.modifierOptions.get(optionId) ?? null,

    listGroupsByRestaurant: async (restaurantId) => {
      const results: ModifierGroupRecord[] = [];
      for (const g of this.modifierGroups.values()) {
        if (g.restaurantId !== restaurantId || g.archivedAt) continue;
        const full = await this.modifierRepo.findGroupById(g.id);
        if (full) results.push(full);
      }
      return results;
    },

    createGroup: async (input) => {
      const now = new Date().toISOString();
      const id = randomUUID();
      this.modifierGroups.set(id, {
        id,
        ...input,
        archivedAt: null,
        createdAt: now,
        updatedAt: now,
      });
      return {
        id,
        ...input,
        archivedAt: null,
        createdAt: now,
        updatedAt: now,
        options: [],
        assignedItemCount: 0,
      };
    },

    updateGroup: async (input) => {
      const cur = this.modifierGroups.get(input.groupId);
      if (!cur) throw new NotFoundError("Modifier group not found.");
      const updated = { ...cur, ...input, updatedAt: new Date().toISOString() };
      this.modifierGroups.set(cur.id, updated);
      const full = await this.modifierRepo.findGroupById(cur.id);
      if (!full) throw new NotFoundError("Modifier group not found.");
      return full;
    },

    archiveGroup: async (groupId) => {
      const cur = this.modifierGroups.get(groupId);
      if (cur) {
        cur.isActive = false;
        cur.archivedAt = new Date().toISOString();
      }
    },

    createOption: async (input) => {
      const now = new Date().toISOString();
      const rec: ModifierOptionRecord = {
        id: randomUUID(),
        ...input,
        createdAt: now,
        updatedAt: now,
      };
      this.modifierOptions.set(rec.id, rec);
      return rec;
    },

    updateOption: async (input) => {
      const cur = this.modifierOptions.get(input.optionId);
      if (!cur) throw new NotFoundError("Modifier option not found.");
      const updated: ModifierOptionRecord = {
        ...cur,
        ...input,
        updatedAt: new Date().toISOString(),
      };
      this.modifierOptions.set(cur.id, updated);
      return updated;
    },

    deleteOption: async (optionId) => {
      this.modifierOptions.delete(optionId);
    },
  };

  public readonly availabilityRepo: MenuAvailabilityRepository = {
    findMenuItemState: async (menuItemId) => {
      const item = this.items.get(menuItemId);
      if (!item) return null;
      return {
        id: item.id,
        restaurantId: item.restaurantId,
        isActive: item.isActive,
        archivedAt: item.archivedAt,
      };
    },

    listForBranch: async (restaurantId, branchId): Promise<BranchMenuItemAvailabilityView[]> => {
      return Array.from(this.items.values())
        .filter((i) => i.restaurantId === restaurantId && !i.archivedAt)
        .map((item) => {
          const ov = this.availabilities.get(`${branchId}:${item.id}`);
          const cat = this.categories.get(item.categoryId);
          const branchOverrideAvailable = ov ? ov.isAvailable : true;
          return {
            menuItemId: item.id,
            categoryId: item.categoryId,
            categoryName: cat?.name ?? "Uncategorized",
            itemName: item.name,
            imageUrl: item.imageUrl,
            pricingMode: item.pricingMode,
            basePrice: item.basePrice,
            restaurantItemActive: item.isActive,
            isAvailable: item.isActive && branchOverrideAvailable,
            branchOverrideAvailable,
            unavailableReason: item.isActive
              ? (ov?.unavailableReason ?? null)
              : "Disabled at restaurant menu level",
            updatedAt: ov?.updatedAt ?? null,
          };
        });
    },

    upsertAvailability: async (input) => {
      const now = new Date().toISOString();
      const rec: StoredAvailability = {
        ...input,
        unavailableReason: input.isAvailable ? null : input.unavailableReason,
        updatedAt: now,
      };
      this.availabilities.set(`${input.branchId}:${input.menuItemId}`, rec);
      return {
        branchId: rec.branchId,
        menuItemId: rec.menuItemId,
        isAvailable: rec.isAvailable,
        unavailableReason: rec.unavailableReason,
        updatedAt: rec.updatedAt,
      };
    },
  };

  public readonly imageStorage: MenuImageStorageAdapter = {
    upload: async (storagePath, bytes) => {
      this.storedImages.set(storagePath, bytes);
      return {
        publicUrl: `https://test.supabase.co/storage/v1/object/public/${MENU_IMAGE_BUCKET}/${storagePath}`,
      };
    },
    remove: async (storagePath) => {
      this.storedImages.delete(storagePath);
    },
  };
}
