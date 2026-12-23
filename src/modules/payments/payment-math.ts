import { centsToNumericPrice, parsePriceToCents } from "@/lib/validation/price";

/**
 * Computes cash change in integer minor units (paisa/cents) to eliminate floating-point drift.
 */
export function calculateCashChange(input: {
  payableTotal: number;
  amountReceived: number;
}): {
  sufficient: boolean;
  payableCents: number;
  receivedCents: number;
  changeCents: number;
  changeAmount: number;
} {
  const payableCents = parsePriceToCents(input.payableTotal);
  const receivedCents = parsePriceToCents(input.amountReceived);
  const diff = receivedCents - payableCents;
  const sufficient = diff >= 0;
  const changeCents = sufficient ? diff : 0;

  return {
    sufficient,
    payableCents,
    receivedCents,
    changeCents,
    changeAmount: centsToNumericPrice(changeCents),
  };
}

export function validateRefundBounds(input: {
  originalAmount: number;
  alreadyRefunded: number;
  requestedRefund: number;
}): {
  valid: boolean;
  remainingCents: number;
  newRefundedTotal: number;
  resultingStatus: "partially_refunded" | "refunded";
} {
  const originalCents = parsePriceToCents(input.originalAmount);
  const alreadyCents = parsePriceToCents(input.alreadyRefunded);
  const requestedCents = parsePriceToCents(input.requestedRefund);
  const remainingCents = Math.max(0, originalCents - alreadyCents);

  if (requestedCents <= 0 || requestedCents > remainingCents) {
    return {
      valid: false,
      remainingCents,
      newRefundedTotal: centsToNumericPrice(alreadyCents),
      resultingStatus: alreadyCents >= originalCents ? "refunded" : "partially_refunded",
    };
  }

  const newRefundedCents = alreadyCents + requestedCents;
  return {
    valid: true,
    remainingCents: originalCents - newRefundedCents,
    newRefundedTotal: centsToNumericPrice(newRefundedCents),
    resultingStatus: newRefundedCents >= originalCents ? "refunded" : "partially_refunded",
  };
}
