import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  Archive,
  BookOpen,
  Clock,
  Edit3,
  ImagePlus,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { useState, type ChangeEvent } from "react";
import { toast } from "sonner";
import { MenuSubnav } from "@/components/shared/menu-subnav";
import {
  DashboardLoadingSkeleton,
  EmptyState,
  ErrorAlert,
  PageHeader,
} from "@/components/shared/page-states";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useViewerSession } from "@/lib/auth/client-auth";
import { formatCurrency } from "@/lib/validation/price";
import {
  archiveItemVariantFn,
  createItemVariantFn,
} from "@/modules/item-variants/variant.functions";
import { listMenuCategoriesFn } from "@/modules/menu-categories/category.functions";
import {
  archiveMenuItemFn,
  createMenuItemFn,
  listMenuItemsFn,
  updateMenuItemFn,
} from "@/modules/menu-items/item.functions";
import type { MenuItemRecord } from "@/modules/menu-items/item.types";
import { listModifierGroupsFn } from "@/modules/modifiers/modifier.functions";
import type { DietaryLabel, MenuPricingMode } from "@/types/domain";

const DIETARY_OPTIONS: Array<{ id: DietaryLabel; label: string }> = [
  { id: "vegetarian", label: "Vegetarian" },
  { id: "vegan", label: "Vegan" },
  { id: "spicy", label: "Spicy" },
  { id: "gluten_free", label: "Gluten-free" },
  { id: "contains_nuts", label: "Contains nuts" },
];

export const Route = createFileRoute("/owner/menu/items")({
  head: () => ({
    meta: [{ title: "Menu Items — DineFlow" }],
  }),
  component: MenuItemsScreen,
});

function MenuItemsScreen() {
  const viewer = useViewerSession();
  const queryClient = useQueryClient();
  const membership = viewer.data?.memberships.find(
    (m) => m.role === "owner" || m.role === "manager",
  );
  const restaurantId = membership?.restaurantId ?? "";
  const isRestaurantActive = membership?.restaurant.status === "active";

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive" | "archived">(
    "all",
  );

  // 10-Section Create / Edit Item Form State
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItemRecord | null>(null);
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [shortDescription, setShortDescription] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [pricingMode, setPricingMode] = useState<MenuPricingMode>("fixed");
  const [basePrice, setBasePrice] = useState("0.00");
  const [prepMinutes, setPrepMinutes] = useState(15);
  const [dietaryLabels, setDietaryLabels] = useState<DietaryLabel[]>([]);
  const [modifierGroupIds, setModifierGroupIds] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Inline Variant Addition State (when editing a variant-based item)
  const [newVariantName, setNewVariantName] = useState("");
  const [newVariantPrice, setNewVariantPrice] = useState("0.00");
  const [newVariantSku, setNewVariantSku] = useState("");
  const [variantBusy, setVariantBusy] = useState(false);

  const categoriesQuery = useQuery({
    queryKey: ["dineflow", "menu", "categories", restaurantId, ""],
    queryFn: () => listMenuCategoriesFn({ data: { restaurantId } }),
    enabled: Boolean(restaurantId),
  });

  const modifiersQuery = useQuery({
    queryKey: ["dineflow", "menu", "modifiers", restaurantId],
    queryFn: () => listModifierGroupsFn({ data: { restaurantId } }),
    enabled: Boolean(restaurantId),
  });

  const itemsQuery = useQuery({
    queryKey: ["dineflow", "menu", "items", restaurantId, categoryFilter, search, statusFilter],
    queryFn: () =>
      listMenuItemsFn({
        data: {
          restaurantId,
          ...(categoryFilter ? { categoryId: categoryFilter } : {}),
          ...(search.trim() ? { search: search.trim() } : {}),
          statusFilter,
        },
      }),
    enabled: Boolean(restaurantId),
  });

  const categories = categoriesQuery.data?.ok ? categoriesQuery.data.data : [];
  const modifierGroups = modifiersQuery.data?.ok ? modifiersQuery.data.data : [];
  const items = itemsQuery.data?.ok ? itemsQuery.data.data : [];

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["dineflow", "menu", "items"] }),
      queryClient.invalidateQueries({ queryKey: ["dineflow", "menu", "dashboard"] }),
      queryClient.invalidateQueries({ queryKey: ["dineflow", "menu", "categories"] }),
    ]);
  };

  const openCreate = () => {
    setEditingItem(null);
    setName("");
    setCategoryId(categories[0]?.id ?? "");
    setShortDescription("");
    setDescription("");
    setImageUrl("");
    setPricingMode("fixed");
    setBasePrice("9.99");
    setPrepMinutes(15);
    setDietaryLabels([]);
    setModifierGroupIds([]);
    setIsActive(true);
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (item: MenuItemRecord) => {
    setEditingItem(item);
    setName(item.name);
    setCategoryId(item.categoryId);
    setShortDescription(item.shortDescription ?? "");
    setDescription(item.description ?? "");
    setImageUrl(item.imageUrl ?? "");
    setPricingMode(item.pricingMode);
    setBasePrice(item.basePrice.toFixed(2));
    setPrepMinutes(item.preparationTimeMinutes);
    setDietaryLabels(item.dietaryLabels);
    setModifierGroupIds(item.modifierGroupIds);
    setIsActive(item.isActive);
    setFormError(null);
    setNewVariantName("");
    setNewVariantPrice("0.00");
    setNewVariantSku("");
    setDialogOpen(true);
  };

  const getAuthHeader = async (): Promise<Record<string, string>> => {
    const { supabase } = await import("@/integrations/supabase/client");
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const handleImageFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !restaurantId) return;
    setUploadingImage(true);
    setFormError(null);

    try {
      const formData = new FormData();
      formData.append("restaurantId", restaurantId);
      formData.append("scope", "items");
      if (imageUrl) formData.append("replaceImageUrl", imageUrl);
      formData.append("file", file);

      const authHeaders = await getAuthHeader();
      const res = await fetch("/api/menu/images", {
        method: "POST",
        credentials: "same-origin",
        headers: authHeaders,
        body: formData,
      });
      const payload = (await res.json()) as
        { ok: true; data: { publicUrl: string } } | { ok: false; error: { message: string } };

      if (!payload.ok) {
        setFormError(payload.error.message);
      } else {
        setImageUrl(payload.data.publicUrl);
        toast.success("Image uploaded.");
      }
    } catch {
      setFormError("Failed to upload image. Please check file size and format.");
    } finally {
      setUploadingImage(false);
      e.target.value = "";
    }
  };

  const handleRemoveImage = async () => {
    if (!imageUrl || !restaurantId) return;
    try {
      const authHeaders = await getAuthHeader();
      await fetch("/api/menu/images", {
        method: "DELETE",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({ restaurantId, imageUrlOrPath: imageUrl }),
      });
    } catch {
      // Clear reference even if remote file was already removed
    }
    setImageUrl("");
    toast.success("Image removed.");
  };

  const handleSaveItem = async () => {
    setFormError(null);
    setSaving(true);

    if (editingItem) {
      const res = await updateMenuItemFn({
        data: {
          itemId: editingItem.id,
          categoryId,
          name,
          shortDescription,
          description,
          imageUrl,
          pricingMode,
          basePrice: pricingMode === "fixed" ? Number(basePrice) : 0,
          preparationTimeMinutes: prepMinutes,
          dietaryLabels,
          isActive,
          sortOrder: editingItem.sortOrder,
          modifierGroupIds,
        },
      });
      setSaving(false);
      if (!res.ok) {
        setFormError(res.error.message);
        return;
      }
      toast.success(`"${name}" updated.`);
      setDialogOpen(false);
      await invalidateAll();
    } else {
      const res = await createMenuItemFn({
        data: {
          restaurantId,
          categoryId,
          name,
          shortDescription,
          description,
          imageUrl,
          pricingMode,
          basePrice: pricingMode === "fixed" ? Number(basePrice) : 0,
          preparationTimeMinutes: prepMinutes,
          dietaryLabels,
          isActive,
          sortOrder: items.length,
          modifierGroupIds,
        },
      });
      setSaving(false);
      if (!res.ok) {
        setFormError(res.error.message);
        return;
      }
      toast.success(
        pricingMode === "variant"
          ? `"${name}" created as inactive. Add at least one variant below to publish it.`
          : `"${name}" created.`,
      );
      await invalidateAll();
      if (pricingMode === "variant") {
        setEditingItem(res.data);
        setIsActive(res.data.isActive);
      } else {
        setDialogOpen(false);
      }
    }
  };

  const handleAddVariant = async () => {
    if (!editingItem || !newVariantName.trim()) return;
    setVariantBusy(true);
    const res = await createItemVariantFn({
      data: {
        menuItemId: editingItem.id,
        name: newVariantName.trim(),
        price: Number(newVariantPrice),
        sku: newVariantSku.trim(),
        sortOrder: editingItem.variants.length,
        isActive: true,
      },
    });
    setVariantBusy(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    setEditingItem({
      ...editingItem,
      variants: [
        ...editingItem.variants,
        {
          id: res.data.id,
          name: res.data.name,
          price: res.data.price,
          sku: res.data.sku,
          sortOrder: res.data.sortOrder,
          isActive: res.data.isActive,
          archivedAt: res.data.archivedAt,
        },
      ],
    });
    setNewVariantName("");
    setNewVariantPrice("0.00");
    setNewVariantSku("");
    toast.success(`Variant "${res.data.name}" added.`);
    await invalidateAll();
  };

  const handleArchiveVariant = async (variantId: string) => {
    if (!editingItem) return;
    const res = await archiveItemVariantFn({ data: { variantId } });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    setEditingItem({
      ...editingItem,
      variants: editingItem.variants.filter((v) => v.id !== variantId),
    });
    toast.success("Variant archived.");
    await invalidateAll();
  };

  const handleArchiveToggle = async (item: MenuItemRecord) => {
    const archive = !item.archivedAt;
    const res = await archiveMenuItemFn({ data: { itemId: item.id, archive } });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(archive ? `"${item.name}" archived.` : `"${item.name}" restored.`);
    await invalidateAll();
  };

  const renderPriceSummary = (item: MenuItemRecord) => {
    if (item.pricingMode === "fixed") {
      return (
        <span className="font-semibold text-foreground">{formatCurrency(item.basePrice)}</span>
      );
    }
    const activeVariants = item.variants.filter((v) => v.isActive && !v.archivedAt);
    if (activeVariants.length === 0) {
      return <span className="text-xs text-amber-700">No active variants</span>;
    }
    const prices = activeVariants.map((v) => v.price);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    return (
      <span className="font-semibold text-foreground">
        {min === max ? formatCurrency(min) : `${formatCurrency(min)} – ${formatCurrency(max)}`}
        <span className="ml-1 text-xs font-normal text-muted-foreground">
          ({activeVariants.length} sizes)
        </span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Central Menu Catalog"
        title="Menu Items"
        description="Manage dishes, fixed or variant pricing, food photography, dietary descriptors, and modifier associations."
        actions={
          <Button
            type="button"
            onClick={openCreate}
            disabled={!isRestaurantActive || categories.length === 0}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Add Menu Item
          </Button>
        }
      />

      <MenuSubnav />

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4 shadow-2xs">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search menu items..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by category"
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as "all" | "active" | "inactive" | "archived")
          }
          aria-label="Filter by status"
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="all">All Non-Archived</option>
          <option value="active">Active Only</option>
          <option value="inactive">Inactive Only</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {/* Items List */}
      {itemsQuery.isLoading ? (
        <DashboardLoadingSkeleton />
      ) : itemsQuery.data && !itemsQuery.data.ok ? (
        <ErrorAlert
          title="Unable to load menu items"
          message={itemsQuery.data.error.message}
          onRetry={() => void itemsQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={categories.length === 0 ? "Create a category first" : "No menu items found"}
          description={
            categories.length === 0
              ? "Add at least one menu category before creating dishes."
              : "Add your first dish with fixed or variant pricing, images, and modifiers."
          }
          action={
            categories.length > 0 ? (
              <Button type="button" onClick={openCreate} disabled={!isRestaurantActive}>
                <Plus className="mr-1.5 h-4 w-4" />
                Create First Item
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <article
              key={item.id}
              className="flex flex-col justify-between overflow-hidden rounded-xl border border-border bg-card shadow-2xs"
            >
              <div>
                <div className="relative h-40 w-full bg-secondary/50">
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                      <BookOpen className="h-8 w-8 opacity-40" />
                    </div>
                  )}
                  <div className="absolute top-3 right-3">
                    <StatusBadge
                      status={item.archivedAt ? "inactive" : item.isActive ? "active" : "inactive"}
                    />
                  </div>
                </div>

                <div className="p-4">
                  <p className="text-[11px] font-semibold tracking-wide text-primary uppercase">
                    {item.categoryName}
                  </p>
                  <h3 className="mt-0.5 text-base font-semibold text-foreground">{item.name}</h3>
                  {item.shortDescription ? (
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                      {item.shortDescription}
                    </p>
                  ) : null}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                    {renderPriceSummary(item)}
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock className="h-3.5 w-3.5" />
                      {item.preparationTimeMinutes} min
                    </span>
                  </div>

                  {item.dietaryLabels.length > 0 ? (
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {item.dietaryLabels.map((lbl) => (
                        <span
                          key={lbl}
                          className="rounded-md bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground capitalize"
                        >
                          {lbl.replace(/_/g, " ")}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-border bg-secondary/20 px-4 py-2.5">
                <span className="text-[11px] text-muted-foreground">
                  {item.modifierGroupIds.length} modifier group(s)
                </span>
                <div className="flex items-center gap-1">
                  {!item.archivedAt ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={!isRestaurantActive}
                      onClick={() => openEdit(item)}
                    >
                      <Edit3 className="mr-1 h-3.5 w-3.5" />
                      Edit
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={!isRestaurantActive}
                    onClick={() => void handleArchiveToggle(item)}
                  >
                    {item.archivedAt ? (
                      <>
                        <RotateCcw className="mr-1 h-3.5 w-3.5 text-emerald-600" />
                        Restore
                      </>
                    ) : (
                      <Archive className="h-3.5 w-3.5 text-rose-600" />
                    )}
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* 10-Section Create / Edit Menu Item Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editingItem ? `Edit — ${editingItem.name}` : "Create Menu Item"}
            </DialogTitle>
            <DialogDescription>
              Configure pricing, variants, modifier groups, imagery, and descriptive dietary tags.
            </DialogDescription>
          </DialogHeader>

          {formError ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {formError}
            </div>
          ) : null}

          <div className="space-y-6">
            {/* 1 & 2. Basic Info & Category */}
            <section className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Item Name *</label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Margherita Pizza"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Category *</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </section>

            {/* 3. Description */}
            <section className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Short Description</label>
                <Input
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                  placeholder="Brief 1-line summary for cards"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  Detailed Description
                </label>
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  placeholder="Ingredients, preparation style, serving notes..."
                />
              </div>
            </section>

            {/* 4. Image Management */}
            <section className="space-y-2 rounded-xl border border-border bg-secondary/20 p-4">
              <p className="text-xs font-semibold text-foreground">
                Food Image (JPEG, PNG, WebP · Max 5 MB)
              </p>
              <div className="flex flex-wrap items-center gap-4">
                {imageUrl ? (
                  <img
                    src={imageUrl}
                    alt="Item preview"
                    className="h-20 w-20 rounded-lg border border-border object-cover"
                  />
                ) : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-lg border border-dashed border-border bg-white text-muted-foreground">
                    <ImagePlus className="h-6 w-6 opacity-50" />
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center rounded-md border border-input bg-white px-3 py-1.5 text-xs font-medium text-foreground shadow-2xs hover:bg-secondary">
                    {uploadingImage ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    {imageUrl ? "Replace Image" : "Upload Image"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      disabled={uploadingImage}
                      onChange={(e) => void handleImageFileChange(e)}
                    />
                  </label>
                  {imageUrl ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-rose-600"
                      onClick={() => void handleRemoveImage()}
                    >
                      <Trash2 className="mr-1 h-3.5 w-3.5" />
                      Remove
                    </Button>
                  ) : null}
                </div>
              </div>
            </section>

            {/* 5 & 6. Conditional Pricing & Variants */}
            <section className="space-y-3 rounded-xl border border-border p-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Pricing Mode</label>
                  <select
                    value={pricingMode}
                    onChange={(e) => setPricingMode(e.target.value as MenuPricingMode)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="fixed">Fixed Price</option>
                    <option value="variant">Variant-Based Price (Sizes / Portions)</option>
                  </select>
                </div>

                {pricingMode === "fixed" ? (
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">Base Price (PKR)</label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={basePrice}
                      onChange={(e) => setBasePrice(e.target.value)}
                    />
                  </div>
                ) : (
                  <div className="flex items-end text-xs text-muted-foreground">
                    Prices come from active variants below. At least 1 active variant is required
                    before publishing.
                  </div>
                )}
              </div>

              {pricingMode === "variant" && editingItem ? (
                <div className="space-y-3 border-t border-border pt-3">
                  <p className="text-xs font-semibold text-foreground">Item Variants</p>
                  {editingItem.variants.length > 0 ? (
                    <div className="divide-y divide-border rounded-lg border border-border">
                      {editingItem.variants.map((v) => (
                        <div
                          key={v.id}
                          className="flex items-center justify-between px-3 py-2 text-xs"
                        >
                          <div>
                            <span className="font-semibold text-foreground">{v.name}</span>
                            {v.sku ? (
                              <span className="ml-2 font-mono text-muted-foreground">{v.sku}</span>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-semibold text-foreground">
                              {formatCurrency(v.price)}
                            </span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => void handleArchiveVariant(v.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-amber-700">
                      No variants yet. Add your first size/variant below.
                    </p>
                  )}

                  <div className="grid gap-2 sm:grid-cols-4">
                    <Input
                      placeholder="Variant (e.g. Large)"
                      value={newVariantName}
                      onChange={(e) => setNewVariantName(e.target.value)}
                    />
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="Price"
                      value={newVariantPrice}
                      onChange={(e) => setNewVariantPrice(e.target.value)}
                    />
                    <Input
                      placeholder="SKU (optional)"
                      value={newVariantSku}
                      onChange={(e) => setNewVariantSku(e.target.value)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={variantBusy || !newVariantName.trim()}
                      onClick={() => void handleAddVariant()}
                    >
                      {variantBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Add"}
                    </Button>
                  </div>
                </div>
              ) : null}
            </section>

            {/* 7. Modifier Groups */}
            <section className="space-y-2">
              <p className="text-xs font-semibold text-foreground">Associated Modifier Groups</p>
              {modifierGroups.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No modifier groups created yet. Create them in the Modifiers tab.
                </p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {modifierGroups.map((g) => {
                    const checked = modifierGroupIds.includes(g.id);
                    return (
                      <label
                        key={g.id}
                        className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs hover:bg-secondary/30"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setModifierGroupIds((prev) =>
                              e.target.checked ? [...prev, g.id] : prev.filter((id) => id !== g.id),
                            )
                          }
                          className="h-3.5 w-3.5 accent-primary"
                        />
                        <span className="font-medium text-foreground">{g.name}</span>
                        <span className="ml-auto text-muted-foreground">
                          {g.options.length} opts
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 8, 9 & 10. Dietary Labels, Prep Time & Availability */}
            <section className="space-y-3">
              <div>
                <p className="text-xs font-semibold text-foreground">
                  Descriptive Dietary Labels (informational only)
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {DIETARY_OPTIONS.map((opt) => {
                    const active = dietaryLabels.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setDietaryLabels((prev) =>
                            active ? prev.filter((l) => l !== opt.id) : [...prev, opt.id],
                          )
                        }
                        className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-white text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    Preparation Time (minutes)
                  </label>
                  <Input
                    type="number"
                    min={1}
                    max={240}
                    value={prepMinutes}
                    onChange={(e) => setPrepMinutes(Number(e.target.value) || 15)}
                  />
                </div>
                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border px-3 py-2.5">
                  <div>
                    <p className="text-xs font-semibold text-foreground">Active on Menu</p>
                    <p className="text-[11px] text-muted-foreground">
                      Inactive items stay unavailable across all branches
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                </label>
              </div>
            </section>

            <div className="flex justify-end gap-2 border-t border-border pt-4">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                disabled={saving || !name.trim() || !categoryId}
                onClick={() => void handleSaveItem()}
              >
                {saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
                {editingItem ? "Save Changes" : "Create Menu Item"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
