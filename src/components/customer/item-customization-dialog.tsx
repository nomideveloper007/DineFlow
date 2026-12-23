import { Clock, Minus, Plus, UtensilsCrossed } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { centsToNumericPrice, formatCurrency } from "@/lib/validation/price";
import { calculateItemPricingCents, validateModifierSelections } from "@/modules/orders/order-pricing";
import type { CartLineItem, CustomerMenuItemView } from "@/modules/orders/order.types";
import { buildCartLineItem } from "@/modules/orders/use-guest-cart";

interface ItemCustomizationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: CustomerMenuItemView | null;
  editingCartItem?: CartLineItem | null | undefined;
  onSave: (line: CartLineItem, editingCartItemId?: string) => void;
}

const DIETARY_LABELS: Record<string, string> = {
  vegetarian: "Vegetarian",
  vegan: "Vegan",
  spicy: "Spicy",
  gluten_free: "Gluten-free",
  contains_nuts: "Contains nuts",
};

export function ItemCustomizationDialog({
  open,
  onOpenChange,
  item,
  editingCartItem,
  onSave,
}: ItemCustomizationDialogProps) {
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [selectedOptionIds, setSelectedOptionIds] = useState<string[]>([]);
  const [quantity, setQuantity] = useState<number>(1);
  const [specialInstructions, setSpecialInstructions] = useState<string>("");
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !item) return;
    setValidationError(null);

    if (editingCartItem) {
      setSelectedVariantId(
        editingCartItem.variantId ??
          (item.pricingMode === "variant" ? (item.variants[0]?.id ?? null) : null),
      );
      setSelectedOptionIds(editingCartItem.modifiers.map((m) => m.modifierOptionId));
      setQuantity(editingCartItem.quantity);
      setSpecialInstructions(editingCartItem.specialInstructions ?? "");
      return;
    }

    setSelectedVariantId(item.pricingMode === "variant" ? (item.variants[0]?.id ?? null) : null);
    setSelectedOptionIds([]);
    setQuantity(1);
    setSpecialInstructions("");
  }, [open, item, editingCartItem]);

  const livePricing = useMemo(() => {
    if (!item) return { unitPrice: 0, lineTotal: 0 };
    const variant =
      item.pricingMode === "variant"
        ? item.variants.find((v) => v.id === selectedVariantId)
        : undefined;
    const baseUnitPrice = variant ? variant.price : item.basePrice;

    const selectedSet = new Set(selectedOptionIds);
    let modifierCents = 0;
    for (const group of item.modifierGroups) {
      for (const opt of group.options) {
        if (selectedSet.has(opt.id)) {
          modifierCents += Math.round(opt.additionalPrice * 100);
        }
      }
    }

    const pricing = calculateItemPricingCents({
      baseUnitPrice,
      modifierUnitTotalCents: modifierCents,
      quantity,
    });
    return {
      unitPrice: centsToNumericPrice(pricing.unitPriceCents),
      lineTotal: centsToNumericPrice(pricing.lineTotalCents),
    };
  }, [item, selectedVariantId, selectedOptionIds, quantity]);

  if (!item) return null;

  const handleToggleOption = (
    group: CustomerMenuItemView["modifierGroups"][number],
    optionId: string,
  ) => {
    setValidationError(null);
    const groupOptionIds = new Set(group.options.map((o) => o.id));

    if (group.selectionType === "single") {
      setSelectedOptionIds((prev) => {
        const withoutGroup = prev.filter((id) => !groupOptionIds.has(id));
        const alreadySelected = prev.includes(optionId);
        if (alreadySelected && !group.isRequired && group.minSelections === 0) {
          return withoutGroup;
        }
        return [...withoutGroup, optionId];
      });
      return;
    }

    setSelectedOptionIds((prev) => {
      if (prev.includes(optionId)) {
        return prev.filter((id) => id !== optionId);
      }
      const currentGroupCount = prev.filter((id) => groupOptionIds.has(id)).length;
      if (currentGroupCount >= group.maxSelections) {
        setValidationError(`You can select up to ${group.maxSelections} options for "${group.name}".`);
        return prev;
      }
      return [...prev, optionId];
    });
  };

  const handleSubmit = () => {
    if (item.pricingMode === "variant" && !selectedVariantId) {
      setValidationError("Please choose an option before adding to cart.");
      return;
    }

    const modCheck = validateModifierSelections(
      item.modifierGroups.map((g) => ({
        ...g,
        isActive: true,
        options: g.options.map((o) => ({ ...o, isActive: true })),
      })),
      selectedOptionIds,
    );

    if (!modCheck.valid) {
      setValidationError(modCheck.errors[0] ?? "Please review your selections.");
      return;
    }

    const line = buildCartLineItem({
      cartItemId: editingCartItem?.cartItemId,
      item,
      variantId: selectedVariantId,
      selectedModifierOptionIds: selectedOptionIds,
      quantity,
      specialInstructions,
    });

    onSave(line, editingCartItem?.cartItemId);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88vh] flex-col gap-0 overflow-hidden p-0 max-sm:top-auto max-sm:right-0 max-sm:bottom-0 max-sm:left-0 max-sm:max-w-full max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-t-2xl max-sm:rounded-b-none sm:max-w-lg">
        <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {item.imageUrl ? (
            <div className="aspect-[16/10] w-full overflow-hidden bg-secondary/40">
              <img
                src={item.imageUrl}
                alt={item.name}
                className="h-full w-full object-cover"
              />
            </div>
          ) : (
            <div className="flex h-36 w-full items-center justify-center bg-secondary/40 text-muted-foreground">
              <UtensilsCrossed className="h-8 w-8 opacity-40" />
            </div>
          )}

          <div className="space-y-5 p-5">
            <DialogHeader className="space-y-1.5 text-left">
              <DialogTitle className="text-xl leading-snug font-bold">{item.name}</DialogTitle>
              {item.description || item.shortDescription ? (
                <DialogDescription className="text-sm leading-relaxed text-muted-foreground">
                  {item.description ?? item.shortDescription}
                </DialogDescription>
              ) : null}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" />
                  ~{item.preparationTimeMinutes} min
                </span>
                {item.dietaryLabels.map((label) => (
                  <Badge key={label} variant="secondary" className="text-xs font-normal">
                    {DIETARY_LABELS[label] ?? label}
                  </Badge>
                ))}
              </div>
            </DialogHeader>
          {/* Variants */}
          {item.pricingMode === "variant" && item.variants.length > 0 ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-semibold">Choose Size / Option</Label>
                <Badge variant="outline" className="text-xs text-primary">
                  Required
                </Badge>
              </div>
              <div className="space-y-2">
                {item.variants.map((variant) => {
                  const selected = selectedVariantId === variant.id;
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => {
                        setSelectedVariantId(variant.id);
                        setValidationError(null);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-3 text-left text-sm transition-colors ${
                        selected
                          ? "border-primary bg-primary/5 font-medium text-foreground"
                          : "border-border bg-card hover:bg-secondary/40"
                      }`}
                    >
                      <span>{variant.name}</span>
                      <span className="font-semibold text-foreground">
                        {formatCurrency(variant.price)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Modifier Groups */}
          {item.modifierGroups.map((group) => {
            const groupOptionIds = new Set(group.options.map((o) => o.id));
            const selectedCount = selectedOptionIds.filter((id) => groupOptionIds.has(id)).length;
            const ruleLabel = group.isRequired
              ? group.selectionType === "single"
                ? "Required · Pick 1"
                : `Required · ${group.minSelections}–${group.maxSelections}`
              : group.selectionType === "single"
                ? "Optional · Pick up to 1"
                : `Optional · Up to ${group.maxSelections}`;

            return (
              <div key={group.id} className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-semibold">{group.name}</Label>
                  <span className="text-xs text-muted-foreground">
                    {ruleLabel} ({selectedCount} selected)
                  </span>
                </div>
                <div className="space-y-2">
                  {group.options.map((option) => {
                    const checked = selectedOptionIds.includes(option.id);
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => handleToggleOption(group, option.id)}
                        className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors ${
                          checked
                            ? "border-primary bg-primary/5 font-medium text-foreground"
                            : "border-border bg-card hover:bg-secondary/40"
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`flex h-4 w-4 items-center justify-center border ${
                              group.selectionType === "single" ? "rounded-full" : "rounded-sm"
                            } ${
                              checked
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-muted-foreground/40"
                            }`}
                          >
                            {checked ? (
                              <span className="h-1.5 w-1.5 rounded-full bg-current" />
                            ) : null}
                          </span>
                          <span>{option.name}</span>
                        </div>
                        <span className="text-xs font-medium text-muted-foreground">
                          {option.additionalPrice > 0
                            ? `+${formatCurrency(option.additionalPrice)}`
                            : "Included"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Special Instructions */}
          <div className="space-y-2">
            <Label htmlFor="special-instructions" className="text-sm font-semibold">
              Special Instructions (Optional)
            </Label>
            <Textarea
              id="special-instructions"
              value={specialInstructions}
              onChange={(e) => setSpecialInstructions(e.target.value)}
              maxLength={300}
              rows={2}
              placeholder="e.g., No onions, sauce on the side..."
            />
          </div>

          {validationError ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
              {validationError}
            </div>
          ) : null}
          </div>
        </div>

        <DialogFooter className="shrink-0 flex-row items-center justify-between gap-3 border-t border-border bg-card px-5 pt-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-10 w-10 rounded-full"
              disabled={quantity <= 1}
              aria-label="Decrease quantity"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            >
              <Minus className="h-4 w-4" />
            </Button>
            <span className="min-w-6 text-center text-base font-bold">{quantity}</span>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-10 w-10 rounded-full"
              disabled={quantity >= 50}
              aria-label="Increase quantity"
              onClick={() => setQuantity((q) => Math.min(50, q + 1))}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>

          <Button type="button" size="lg" className="h-11 flex-1 rounded-xl" onClick={handleSubmit}>
            {editingCartItem ? "Update" : "Add to Cart"} ·{" "}
            {formatCurrency(livePricing.lineTotal)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
