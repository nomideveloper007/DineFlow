import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Edit3,
  FolderTree,
  Loader2,
  Plus,
  Search,
} from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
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
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useViewerSession } from "@/lib/auth/client-auth";
import {
  createMenuCategoryFn,
  listMenuCategoriesFn,
  removeMenuCategoryFn,
  reorderMenuCategoriesFn,
  updateMenuCategoryFn,
} from "@/modules/menu-categories/category.functions";
import type { MenuCategoryWithCount } from "@/modules/menu-categories/category.types";

const categoryFormSchema = z.object({
  name: z.string().trim().min(1, "Category name is required.").max(120),
  description: z.string().trim().max(500).optional(),
  isActive: z.boolean(),
});
type CategoryFormValues = z.infer<typeof categoryFormSchema>;

export const Route = createFileRoute("/owner/menu/categories")({
  head: () => ({
    meta: [{ title: "Menu Categories — DineFlow" }],
  }),
  component: MenuCategoriesScreen,
});

function MenuCategoriesScreen() {
  const viewer = useViewerSession();
  const queryClient = useQueryClient();
  const membership = viewer.data?.memberships.find(
    (m) => m.role === "owner" || m.role === "manager",
  );
  const restaurantId = membership?.restaurantId ?? "";
  const isRestaurantActive = membership?.restaurant.status === "active";

  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<MenuCategoryWithCount | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Archive / Delete with optional item reassignment dialog
  const [removingCategory, setRemovingCategory] = useState<MenuCategoryWithCount | null>(null);
  const [targetCategoryId, setTargetCategoryId] = useState<string>("");
  const [removeMode, setRemoveMode] = useState<"archive" | "delete">("archive");
  const [removeBusy, setRemoveBusy] = useState(false);

  const categoriesQuery = useQuery({
    queryKey: ["dineflow", "menu", "categories", restaurantId, search],
    queryFn: () =>
      listMenuCategoriesFn({
        data: { restaurantId, ...(search.trim() ? { search: search.trim() } : {}) },
      }),
    enabled: Boolean(restaurantId),
  });

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: { name: "", description: "", isActive: true },
  });

  const openCreate = () => {
    setEditing(null);
    setFormError(null);
    form.reset({ name: "", description: "", isActive: true });
    setDialogOpen(true);
  };

  const openEdit = (cat: MenuCategoryWithCount) => {
    setEditing(cat);
    setFormError(null);
    form.reset({ name: cat.name, description: cat.description ?? "", isActive: cat.isActive });
    setDialogOpen(true);
  };

  const invalidateMenu = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["dineflow", "menu", "categories"] }),
      queryClient.invalidateQueries({ queryKey: ["dineflow", "menu", "dashboard"] }),
    ]);
  };

  const onSubmit = async (values: CategoryFormValues) => {
    setFormError(null);
    if (editing) {
      const res = await updateMenuCategoryFn({
        data: {
          categoryId: editing.id,
          name: values.name,
          description: values.description ?? "",
          sortOrder: editing.sortOrder,
          isActive: values.isActive,
        },
      });
      if (!res.ok) {
        setFormError(res.error.message);
        return;
      }
      toast.success(`Category "${values.name}" updated.`);
    } else {
      const res = await createMenuCategoryFn({
        data: {
          restaurantId,
          name: values.name,
          description: values.description ?? "",
          isActive: values.isActive,
        },
      });
      if (!res.ok) {
        setFormError(res.error.message);
        return;
      }
      toast.success(`Category "${values.name}" created.`);
    }
    setDialogOpen(false);
    await invalidateMenu();
  };

  const categories = categoriesQuery.data?.ok ? categoriesQuery.data.data : [];

  const handleMoveOrder = async (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= categories.length) return;
    const reordered = [...categories];
    const [moved] = reordered.splice(index, 1);
    if (!moved) return;
    reordered.splice(nextIndex, 0, moved);

    const res = await reorderMenuCategoriesFn({
      data: {
        restaurantId,
        orderedCategoryIds: reordered.map((c) => c.id),
      },
    });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success("Category order saved.");
    await invalidateMenu();
  };

  const handleRemove = async () => {
    if (!removingCategory) return;
    setRemoveBusy(true);
    const res = await removeMenuCategoryFn({
      data: {
        categoryId: removingCategory.id,
        mode: removeMode,
        ...(targetCategoryId ? { targetCategoryId } : {}),
      },
    });
    setRemoveBusy(false);

    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }

    toast.success(
      res.data.movedItemsCount > 0
        ? `Category ${removeMode}d and ${res.data.movedItemsCount} item(s) reassigned.`
        : `Category ${removeMode}d.`,
    );
    setRemovingCategory(null);
    setTargetCategoryId("");
    await invalidateMenu();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Menu Organization"
        title="Menu Categories"
        description="Create, reorder, activate, or archive categories for your central restaurant menu."
        actions={
          <Button type="button" onClick={openCreate} disabled={!isRestaurantActive}>
            <Plus className="mr-1.5 h-4 w-4" />
            Add Category
          </Button>
        }
      />

      <MenuSubnav />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 shadow-2xs">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search categories..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <span className="text-xs text-muted-foreground">
          <strong className="text-foreground">{categories.length}</strong> categories
        </span>
      </div>

      {categoriesQuery.isLoading ? (
        <DashboardLoadingSkeleton />
      ) : categoriesQuery.data && !categoriesQuery.data.ok ? (
        <ErrorAlert
          title="Unable to load categories"
          message={categoriesQuery.data.error.message}
          onRetry={() => void categoriesQuery.refetch()}
        />
      ) : categories.length === 0 ? (
        <EmptyState
          icon={FolderTree}
          title="No menu categories yet"
          description="Create categories like Burgers, Pizzas, Drinks, or Desserts to organize your menu items."
          action={
            <Button type="button" onClick={openCreate} disabled={!isRestaurantActive}>
              <Plus className="mr-1.5 h-4 w-4" />
              Create First Category
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-secondary/50 text-xs font-semibold text-muted-foreground uppercase">
                <tr>
                  <th className="px-5 py-3">Order</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3">Items</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {categories.map((cat, idx) => (
                  <tr key={cat.id} className="hover:bg-secondary/20">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={idx === 0 || !isRestaurantActive || Boolean(search.trim())}
                          onClick={() => void handleMoveOrder(idx, -1)}
                          aria-label="Move category up"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={
                            idx === categories.length - 1 ||
                            !isRestaurantActive ||
                            Boolean(search.trim())
                          }
                          onClick={() => void handleMoveOrder(idx, 1)}
                          aria-label="Move category down"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-foreground">{cat.name}</p>
                      {cat.description ? (
                        <p className="mt-0.5 text-xs text-muted-foreground">{cat.description}</p>
                      ) : null}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-muted-foreground">
                      <strong className="text-foreground">{cat.itemCount}</strong> total ·{" "}
                      {cat.activeItemCount} active
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={cat.isActive ? "active" : "inactive"} />
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={!isRestaurantActive}
                          onClick={() => openEdit(cat)}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={!isRestaurantActive}
                          onClick={() => {
                            setRemovingCategory(cat);
                            setTargetCategoryId("");
                            setRemoveMode("archive");
                          }}
                        >
                          <Archive className="h-3.5 w-3.5 text-rose-600" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Category Modal */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Category" : "Create Menu Category"}</DialogTitle>
            <DialogDescription>
              Categories group items across all branches of your restaurant.
            </DialogDescription>
          </DialogHeader>

          {formError ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {formError}
            </div>
          ) : null}

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Category Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Wood-Fired Pizzas" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description (optional)</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Short description shown under this menu section"
                        rows={3}
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="isActive"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
                    <div>
                      <FormLabel className="text-sm">Active Category</FormLabel>
                      <p className="text-xs text-muted-foreground">
                        Inactive categories are hidden in menu previews
                      </p>
                    </div>
                    <FormControl>
                      <input
                        type="checkbox"
                        checked={field.value}
                        onChange={(e) => field.onChange(e.target.checked)}
                        className="h-4 w-4 accent-primary"
                      />
                    </FormControl>
                  </FormItem>
                )}
              />

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : null}
                  {editing ? "Save Changes" : "Create Category"}
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Safe Archive / Delete Category Dialog */}
      <Dialog
        open={Boolean(removingCategory)}
        onOpenChange={(open) => {
          if (!open) setRemovingCategory(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Remove Category — {removingCategory?.name}</DialogTitle>
            <DialogDescription>
              Categories containing active items cannot be removed unless you move those items to
              another category first.
            </DialogDescription>
          </DialogHeader>

          {removingCategory ? (
            <div className="space-y-4">
              {removingCategory.activeItemCount > 0 ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  This category currently contains{" "}
                  <strong>{removingCategory.activeItemCount} active item(s)</strong>. Select a
                  destination category below to reassign them automatically.
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  Move items to category (optional)
                </label>
                <select
                  value={targetCategoryId}
                  onChange={(e) => setTargetCategoryId(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">Do not move items</option>
                  {categories
                    .filter((c) => c.id !== removingCategory.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Removal Mode</label>
                <select
                  value={removeMode}
                  onChange={(e) => setRemoveMode(e.target.value as "archive" | "delete")}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="archive">Archive (preserves historical references)</option>
                  <option value="delete">Permanent Delete (only if empty)</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setRemovingCategory(null)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={removeBusy}
                  onClick={() => void handleRemove()}
                >
                  {removeBusy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
                  Confirm {removeMode === "delete" ? "Delete" : "Archive"}
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
