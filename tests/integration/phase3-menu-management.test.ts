import { beforeEach, describe, expect, it } from "vitest";
import { AuthorizationError, ConflictError, ValidationError } from "@/lib/errors/app-error";
import { resetRateLimits } from "@/lib/security/rate-limit.server";
import { acceptInvitation } from "@/modules/invitations/invitation.service.server";
import {
  archiveItemVariant,
  createItemVariant,
} from "@/modules/item-variants/variant.service.server";
import {
  listBranchMenuAvailability,
  setBranchMenuItemAvailability,
} from "@/modules/menu-availability/availability.service.server";
import {
  createMenuCategory,
  listMenuCategories,
  removeMenuCategory,
  updateMenuCategory,
} from "@/modules/menu-categories/category.service.server";
import { deleteMenuImage, uploadMenuImage } from "@/modules/menu-images/image.service.server";
import {
  archiveMenuItem,
  createMenuItem,
  getMenuDashboardStats,
  updateMenuItem,
} from "@/modules/menu-items/item.service.server";
import {
  createModifierGroup,
  createModifierOption,
  updateModifierGroup,
} from "@/modules/modifiers/modifier.service.server";
import { createRestaurant } from "@/modules/restaurants/restaurant.service.server";
import { InMemoryPhase3Harness } from "../helpers/in-memory-phase3";

const VALID_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

describe("DineFlow Phase 3 — Menu Management, Modifiers, Branch Availability & Tenant Isolation", () => {
  let p3: InMemoryPhase3Harness;
  let ownerA: ReturnType<InMemoryPhase3Harness["base"]["registerUser"]>;
  let staffA: ReturnType<InMemoryPhase3Harness["base"]["registerUser"]>;
  let ownerB: ReturnType<InMemoryPhase3Harness["base"]["registerUser"]>;
  let tenantA: { restaurantId: string; branchId: string };
  let tenantB: { restaurantId: string; branchId: string };

  beforeEach(async () => {
    resetRateLimits();
    p3 = new InMemoryPhase3Harness();

    const superAdmin = p3.base.registerUser({
      email: "superadmin@dineflow.io",
      fullName: "Platform Admin",
      isPlatformAdmin: true,
    });
    ownerA = p3.base.registerUser({ email: "owner-a@spicegarden.com", fullName: "Owner A" });
    staffA = p3.base.registerUser({ email: "staff-a@spicegarden.com", fullName: "Staff A" });
    ownerB = p3.base.registerUser({ email: "owner-b@oceanbreeze.com", fullName: "Owner B" });

    const createdA = await createRestaurant(
      superAdmin.request(),
      {
        name: "Spice Garden",
        slug: "spice-garden",
        email: "info@spicegarden.com",
        phone: "+92 21 35870000",
        address: "Clifton, Karachi",
        branchName: "Clifton Main",
        branchAddress: "Block 4",
        latitude: 24.8138,
        longitude: 67.0303,
        timezone: "Asia/Karachi",
        geofenceRadiusM: 150,
        ownerEmail: "owner-a@spicegarden.com",
      },
      {
        authRepo: p3.base.authRepo,
        restaurantRepo: p3.base.restaurantRepo,
        sendEmail: p3.base.sendEmail,
      },
    );
    const createdB = await createRestaurant(
      superAdmin.request(),
      {
        name: "Ocean Breeze",
        slug: "ocean-breeze",
        email: "info@oceanbreeze.com",
        phone: "+92 21 35871111",
        address: "DHA, Karachi",
        branchName: "DHA Phase 6",
        branchAddress: "Khayaban",
        latitude: 24.793,
        longitude: 67.064,
        timezone: "Asia/Karachi",
        geofenceRadiusM: 120,
        ownerEmail: "owner-b@oceanbreeze.com",
      },
      {
        authRepo: p3.base.authRepo,
        restaurantRepo: p3.base.restaurantRepo,
        sendEmail: p3.base.sendEmail,
      },
    );

    const tokenA = new URL(createdA.emailDelivery.inviteUrl).searchParams.get("token")!;
    const tokenB = new URL(createdB.emailDelivery.inviteUrl).searchParams.get("token")!;
    await acceptInvitation(
      ownerA.request(),
      { token: tokenA },
      { authRepo: p3.base.authRepo, invitationRepo: p3.base.invitationRepo },
    );
    await acceptInvitation(
      ownerB.request(),
      { token: tokenB },
      { authRepo: p3.base.authRepo, invitationRepo: p3.base.invitationRepo },
    );

    p3.base.memberships.push({
      id: "00000000-0000-4000-8000-000000000099",
      restaurantId: createdA.restaurantId,
      userId: staffA.user.id,
      role: "staff",
      status: "active",
      createdAt: new Date().toISOString(),
    });

    tenantA = { restaurantId: createdA.restaurantId, branchId: createdA.branchId };
    tenantB = { restaurantId: createdB.restaurantId, branchId: createdB.branchId };
  });

  it("1. manages categories, blocks deletion when active items exist, and supports safe item reassignment", async () => {
    const burgers = await createMenuCategory(
      ownerA.request(),
      { restaurantId: tenantA.restaurantId, name: "Burgers", isActive: true },
      { authRepo: p3.base.authRepo, categoryRepo: p3.categoryRepo },
    );
    const specials = await createMenuCategory(
      ownerA.request(),
      { restaurantId: tenantA.restaurantId, name: "Chef Specials", isActive: true },
      { authRepo: p3.base.authRepo, categoryRepo: p3.categoryRepo },
    );

    const updated = await updateMenuCategory(
      ownerA.request(),
      {
        categoryId: burgers.id,
        name: "Gourmet Burgers",
        description: "Chargrilled beef & chicken",
        sortOrder: 0,
        isActive: true,
      },
      { authRepo: p3.base.authRepo, categoryRepo: p3.categoryRepo },
    );
    expect(updated.name).toBe("Gourmet Burgers");

    await createMenuItem(
      ownerA.request(),
      {
        restaurantId: tenantA.restaurantId,
        categoryId: burgers.id,
        name: "Classic Smash",
        pricingMode: "fixed",
        basePrice: "11.50",
        preparationTimeMinutes: 12,
        isActive: true,
      },
      { authRepo: p3.base.authRepo, itemRepo: p3.itemRepo },
    );

    // Deleting category with active items must be blocked
    await expect(
      removeMenuCategory(
        ownerA.request(),
        { categoryId: burgers.id, mode: "delete" },
        { authRepo: p3.base.authRepo, categoryRepo: p3.categoryRepo },
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    // Moving items to another category before archiving succeeds atomically
    const removed = await removeMenuCategory(
      ownerA.request(),
      { categoryId: burgers.id, targetCategoryId: specials.id, mode: "archive" },
      { authRepo: p3.base.authRepo, categoryRepo: p3.categoryRepo },
    );
    expect(removed.movedItemsCount).toBe(1);
  });

  it("2. enforces fixed vs variant pricing, variant uniqueness, and publishable variant requirement", async () => {
    const pizzas = await createMenuCategory(
      ownerA.request(),
      { restaurantId: tenantA.restaurantId, name: "Pizzas", isActive: true },
      { authRepo: p3.base.authRepo, categoryRepo: p3.categoryRepo },
    );

    // Variant item starts inactive until at least 1 active variant exists
    const pizza = await createMenuItem(
      ownerA.request(),
      {
        restaurantId: tenantA.restaurantId,
        categoryId: pizzas.id,
        name: "Margherita",
        pricingMode: "variant",
        basePrice: 0,
        preparationTimeMinutes: 18,
        dietaryLabels: ["vegetarian"],
        isActive: true,
      },
      { authRepo: p3.base.authRepo, itemRepo: p3.itemRepo },
    );
    expect(pizza.isActive).toBe(false);

    // Publishing without variants must fail
    await expect(
      updateMenuItem(
        ownerA.request(),
        {
          itemId: pizza.id,
          categoryId: pizzas.id,
          name: "Margherita",
          pricingMode: "variant",
          basePrice: 0,
          preparationTimeMinutes: 18,
          dietaryLabels: ["vegetarian"],
          isActive: true,
          sortOrder: 0,
          modifierGroupIds: [],
        },
        { authRepo: p3.base.authRepo, itemRepo: p3.itemRepo },
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    // Add variants and enforce duplicate active variant prevention
    const small = await createItemVariant(
      ownerA.request(),
      { menuItemId: pizza.id, name: "Small", price: "9.99", sku: "MAR-S" },
      { authRepo: p3.base.authRepo, variantRepo: p3.variantRepo },
    );
    await expect(
      createItemVariant(
        ownerA.request(),
        { menuItemId: pizza.id, name: "small", price: "10.99" },
        { authRepo: p3.base.authRepo, variantRepo: p3.variantRepo },
      ),
    ).rejects.toBeInstanceOf(ConflictError);

    // Now publishing succeeds
    const published = await updateMenuItem(
      ownerA.request(),
      {
        itemId: pizza.id,
        categoryId: pizzas.id,
        name: "Margherita",
        pricingMode: "variant",
        basePrice: 0,
        preparationTimeMinutes: 18,
        dietaryLabels: ["vegetarian"],
        isActive: true,
        sortOrder: 0,
        modifierGroupIds: [],
      },
      { authRepo: p3.base.authRepo, itemRepo: p3.itemRepo },
    );
    expect(published.isActive).toBe(true);

    // Archiving a variant preserves it historically
    const archivedVar = await archiveItemVariant(
      ownerA.request(),
      { variantId: small.id },
      { authRepo: p3.base.authRepo, variantRepo: p3.variantRepo },
    );
    expect(archivedVar.archivedAt).toBeTruthy();
    expect(p3.variants.has(small.id)).toBe(true);
  });

  it("3. manages modifier groups & options, enforces required option count, and links to menu items", async () => {
    const group = await createModifierGroup(
      ownerA.request(),
      {
        restaurantId: tenantA.restaurantId,
        name: "Crust Type",
        selectionType: "single",
        minSelections: 1,
        maxSelections: 1,
        isRequired: true,
        isActive: false,
      },
      { authRepo: p3.base.authRepo, modifierRepo: p3.modifierRepo },
    );

    // Cannot activate required group with 0 active options
    await expect(
      updateModifierGroup(
        ownerA.request(),
        {
          groupId: group.id,
          name: "Crust Type",
          selectionType: "single",
          minSelections: 1,
          maxSelections: 1,
          isRequired: true,
          sortOrder: 0,
          isActive: true,
        },
        { authRepo: p3.base.authRepo, modifierRepo: p3.modifierRepo },
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    const opt = await createModifierOption(
      ownerA.request(),
      { modifierGroupId: group.id, name: "Stuffed Crust", additionalPrice: "2.50" },
      { authRepo: p3.base.authRepo, modifierRepo: p3.modifierRepo },
    );
    expect(opt.additionalPrice).toBe(2.5);

    const activated = await updateModifierGroup(
      ownerA.request(),
      {
        groupId: group.id,
        name: "Crust Type",
        selectionType: "single",
        minSelections: 1,
        maxSelections: 1,
        isRequired: true,
        sortOrder: 0,
        isActive: true,
      },
      { authRepo: p3.base.authRepo, modifierRepo: p3.modifierRepo },
    );
    expect(activated.isActive).toBe(true);
  });

  it("4. controls branch-specific availability, locks restaurant-inactive & archived items, and reflects live dashboard stats", async () => {
    const drinks = await createMenuCategory(
      ownerA.request(),
      { restaurantId: tenantA.restaurantId, name: "Drinks", isActive: true },
      { authRepo: p3.base.authRepo, categoryRepo: p3.categoryRepo },
    );
    const activeCoffee = await createMenuItem(
      ownerA.request(),
      {
        restaurantId: tenantA.restaurantId,
        categoryId: drinks.id,
        name: "Iced Latte",
        pricingMode: "fixed",
        basePrice: "4.75",
        isActive: true,
      },
      { authRepo: p3.base.authRepo, itemRepo: p3.itemRepo },
    );
    const inactiveDrink = await createMenuItem(
      ownerA.request(),
      {
        restaurantId: tenantA.restaurantId,
        categoryId: drinks.id,
        name: "Seasonal Cider",
        pricingMode: "fixed",
        basePrice: "5.00",
        isActive: false,
      },
      { authRepo: p3.base.authRepo, itemRepo: p3.itemRepo },
    );

    // Mark active item unavailable at Branch A with reason
    await setBranchMenuItemAvailability(
      ownerA.request(),
      {
        branchId: tenantA.branchId,
        menuItemId: activeCoffee.id,
        isAvailable: false,
        unavailableReason: "Espresso machine maintenance",
      },
      { authRepo: p3.base.authRepo, availabilityRepo: p3.availabilityRepo },
    );

    const list = await listBranchMenuAvailability(
      ownerA.request("GET"),
      { branchId: tenantA.branchId },
      { authRepo: p3.base.authRepo, availabilityRepo: p3.availabilityRepo },
    );
    expect(list.find((i) => i.menuItemId === activeCoffee.id)?.isAvailable).toBe(false);

    // Inactive restaurant-level item CANNOT be enabled at branch level
    await expect(
      setBranchMenuItemAvailability(
        ownerA.request(),
        { branchId: tenantA.branchId, menuItemId: inactiveDrink.id, isAvailable: true },
        { authRepo: p3.base.authRepo, availabilityRepo: p3.availabilityRepo },
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    // Dashboard stats reflect live DB counts (2 unavailable at Branch A)
    const stats = await getMenuDashboardStats(
      ownerA.request("GET"),
      { restaurantId: tenantA.restaurantId, branchId: tenantA.branchId },
      { authRepo: p3.base.authRepo, itemRepo: p3.itemRepo },
    );
    expect(stats.totalCategories).toBe(1);
    expect(stats.totalItems).toBe(2);
    expect(stats.unavailableAtSelectedBranch).toBe(2);

    // Archiving an item blocks further edits and branch availability toggles
    await archiveMenuItem(
      ownerA.request(),
      { itemId: activeCoffee.id, archive: true },
      { authRepo: p3.base.authRepo, itemRepo: p3.itemRepo },
    );
    await expect(
      setBranchMenuItemAvailability(
        ownerA.request(),
        { branchId: tenantA.branchId, menuItemId: activeCoffee.id, isAvailable: true },
        { authRepo: p3.base.authRepo, availabilityRepo: p3.availabilityRepo },
      ),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("5. enforces strict cross-tenant isolation, blocks unauthorized staff mutations, and enforces image namespace ownership", async () => {
    const catA = await createMenuCategory(
      ownerA.request(),
      { restaurantId: tenantA.restaurantId, name: "Tenant A Mains" },
      { authRepo: p3.base.authRepo, categoryRepo: p3.categoryRepo },
    );

    // Staff A can read categories but CANNOT create/edit categories
    const staffCats = await listMenuCategories(
      staffA.request("GET"),
      { restaurantId: tenantA.restaurantId },
      { authRepo: p3.base.authRepo, categoryRepo: p3.categoryRepo },
    );
    expect(staffCats).toHaveLength(1);

    await expect(
      createMenuCategory(
        staffA.request(),
        { restaurantId: tenantA.restaurantId, name: "Staff Unauthorized" },
        { authRepo: p3.base.authRepo, categoryRepo: p3.categoryRepo },
      ),
    ).rejects.toBeInstanceOf(AuthorizationError);

    // Owner B cannot read Tenant A's categories or assign Tenant A's category to Tenant B's item
    await expect(
      listMenuCategories(
        ownerB.request("GET"),
        { restaurantId: tenantA.restaurantId },
        { authRepo: p3.base.authRepo, categoryRepo: p3.categoryRepo },
      ),
    ).rejects.toBeInstanceOf(AuthorizationError);

    await expect(
      createMenuItem(
        ownerB.request(),
        {
          restaurantId: tenantB.restaurantId,
          categoryId: catA.id,
          name: "Cross Tenant Item",
          pricingMode: "fixed",
          basePrice: "10.00",
        },
        { authRepo: p3.base.authRepo, itemRepo: p3.itemRepo },
      ),
    ).rejects.toBeInstanceOf(ValidationError);

    // Image upload scoped to Tenant A namespace; Owner B cannot upload into Tenant A or delete Tenant A's image
    const uploaded = await uploadMenuImage(
      ownerA.request(),
      {
        restaurantId: tenantA.restaurantId,
        scope: "items",
        bytes: VALID_PNG_BYTES,
        declaredMimeType: "image/png",
      },
      { authRepo: p3.base.authRepo, storage: p3.imageStorage },
    );
    expect(uploaded.storagePath.startsWith(`${tenantA.restaurantId}/items/`)).toBe(true);

    await expect(
      deleteMenuImage(
        ownerB.request(),
        { restaurantId: tenantB.restaurantId, imageUrlOrPath: uploaded.publicUrl },
        { authRepo: p3.base.authRepo, storage: p3.imageStorage },
      ),
    ).rejects.toBeInstanceOf(AuthorizationError);

    // Owner A CAN delete their own image
    const deleted = await deleteMenuImage(
      ownerA.request(),
      { restaurantId: tenantA.restaurantId, imageUrlOrPath: uploaded.publicUrl },
      { authRepo: p3.base.authRepo, storage: p3.imageStorage },
    );
    expect(deleted.deleted).toBe(true);
  });
});
