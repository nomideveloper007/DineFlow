import { centsToNumericPrice, parsePriceToCents } from "@/lib/validation/price";
import type { OrderPricingSummary } from "@/modules/orders/order.types";
import type { ModifierSelectionType } from "@/types/domain";

export interface ModifierGroupRuleInput {
  id: string;
  name: string;
  selectionType: ModifierSelectionType;
  minSelections: number;
  maxSelections: number;
  isRequired: boolean;
  isActive: boolean;
  options: {
    id: string;
    name: string;
    additionalPrice: number;
    isActive: boolean;
  }[];
}

export interface ValidatedModifierPick {
  modifierGroupId: string;
  modifierOptionId: string;
  groupName: string;
  optionName: string;
  additionalPrice: number;
  additionalPriceCents: number;
}

export interface ModifierValidationResult {
  valid: boolean;
  errors: string[];
  selectedModifiers: ValidatedModifierPick[];
  modifierUnitTotalCents: number;
}

/**
 * Validates selected modifier option IDs against an item's attached modifier groups
 * using integer cents for all price aggregations.
 */
export function validateModifierSelections(
  groups: ModifierGroupRuleInput[],
  selectedOptionIds: string[],
): ModifierValidationResult {
  const errors: string[] = [];
  const dedupedOptionIds = Array.from(new Set(selectedOptionIds));
  const optionLookup = new Map<
    string,
    {
      group: ModifierGroupRuleInput;
      option: ModifierGroupRuleInput["options"][number];
    }
  >();

  for (const group of groups) {
    if (!group.isActive) continue;
    for (const option of group.options) {
      if (!option.isActive) continue;
      optionLookup.set(option.id, { group, option });
    }
  }

  const selectionsByGroup = new Map<string, ValidatedModifierPick[]>();

  for (const optionId of dedupedOptionIds) {
    const match = optionLookup.get(optionId);
    if (!match) {
      errors.push("One or more selected add-ons are no longer available.");
      continue;
    }

    const additionalPriceCents = parsePriceToCents(match.option.additionalPrice);
    const pick: ValidatedModifierPick = {
      modifierGroupId: match.group.id,
      modifierOptionId: match.option.id,
      groupName: match.group.name,
      optionName: match.option.name,
      additionalPrice: centsToNumericPrice(additionalPriceCents),
      additionalPriceCents,
    };

    const existing = selectionsByGroup.get(match.group.id) ?? [];
    existing.push(pick);
    selectionsByGroup.set(match.group.id, existing);
  }

  for (const group of groups) {
    if (!group.isActive) continue;

    const count = (selectionsByGroup.get(group.id) ?? []).length;
    const effectiveMin = group.isRequired ? Math.max(1, group.minSelections) : group.minSelections;
    const effectiveMax = group.selectionType === "single" ? 1 : group.maxSelections;

    if (count < effectiveMin) {
      errors.push(
        effectiveMin === 1
          ? `Please select an option for "${group.name}".`
          : `Please select at least ${effectiveMin} options for "${group.name}".`,
      );
    }

    if (count > effectiveMax) {
      errors.push(
        effectiveMax === 1
          ? `Only 1 option can be selected for "${group.name}".`
          : `You can select up to ${effectiveMax} options for "${group.name}".`,
      );
    }
  }

  const selectedModifiers: ValidatedModifierPick[] = [];
  let modifierUnitTotalCents = 0;

  for (const group of groups) {
    const picks = selectionsByGroup.get(group.id);
    if (!picks) continue;
    for (const pick of picks) {
      selectedModifiers.push(pick);
      modifierUnitTotalCents += pick.additionalPriceCents;
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    selectedModifiers,
    modifierUnitTotalCents,
  };
}

export function calculateItemPricingCents(input: {
  baseUnitPrice: number;
  modifierUnitTotalCents: number;
  quantity: number;
}): {
  baseUnitPriceCents: number;
  modifierUnitTotalCents: number;
  unitPriceCents: number;
  lineTotalCents: number;
} {
  if (!Number.isInteger(input.quantity) || input.quantity < 1) {
    throw new Error("Quantity must be a positive integer.");
  }
  const baseUnitPriceCents = parsePriceToCents(input.baseUnitPrice);
  const unitPriceCents = baseUnitPriceCents + input.modifierUnitTotalCents;
  const lineTotalCents = unitPriceCents * input.quantity;
  return {
    baseUnitPriceCents,
    modifierUnitTotalCents: input.modifierUnitTotalCents,
    unitPriceCents,
    lineTotalCents,
  };
}

/**
 * Computes subtotal, tax, service charge, and total in integer cents
 * using standard half-up rounding on basis points (ratePercent * 100).
 */
export function calculateOrderTotals(input: {
  lineTotalCentsList: number[];
  taxRatePercent?: number | undefined;
  serviceChargePercent?: number | undefined;
}): OrderPricingSummary {
  const subtotalCents = input.lineTotalCentsList.reduce((acc, val) => acc + val, 0);
  const taxRatePercent = Math.max(0, Math.min(100, input.taxRatePercent ?? 0));
  const serviceChargePercent = Math.max(0, Math.min(100, input.serviceChargePercent ?? 0));

  const taxBasisPoints = Math.round(taxRatePercent * 100);
  const serviceBasisPoints = Math.round(serviceChargePercent * 100);

  const taxCents = Math.round((subtotalCents * taxBasisPoints) / 10_000);
  const serviceChargeCents = Math.round((subtotalCents * serviceBasisPoints) / 10_000);
  const totalCents = subtotalCents + taxCents + serviceChargeCents;

  return {
    subtotal: centsToNumericPrice(subtotalCents),
    taxAmount: centsToNumericPrice(taxCents),
    serviceCharge: centsToNumericPrice(serviceChargeCents),
    totalAmount: centsToNumericPrice(totalCents),
    taxRatePercent,
    serviceChargePercent,
  };
}
