import { z } from "zod";

/**
 * Exact 2-decimal currency representation using integer minor units (cents)
 * to avoid IEEE-754 floating-point drift in financial calculations.
 */
export function parsePriceToCents(value: number | string): number {
  const normalized = typeof value === "number" ? value.toFixed(2) : value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    throw new Error("Price must be a non-negative decimal with at most 2 decimal places.");
  }
  const [wholeStr = "0", fracStr = ""] = normalized.split(".");
  const whole = Number.parseInt(wholeStr, 10);
  const frac = Number.parseInt(fracStr.padEnd(2, "0"), 10);
  return whole * 100 + frac;
}

export function centsToNumericPrice(cents: number): number {
  return Number((cents / 100).toFixed(2));
}

export function formatCurrency(price: number, currencySymbol = "PKR "): string {
  const cents = Math.round(price * 100);
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  return `${sign}${currencySymbol}${whole}.${frac}`;
}

export const nonNegativePriceSchema = z.union([z.number(), z.string()]).transform((val, ctx) => {
  const str = typeof val === "number" ? String(val) : val.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(str)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Price must be a non-negative amount with up to 2 decimal places.",
    });
    return z.NEVER;
  }
  const cents = parsePriceToCents(str);
  if (cents < 0 || cents > 10_000_000) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Price must be between 0.00 and 100,000.00.",
    });
    return z.NEVER;
  }
  return centsToNumericPrice(cents);
});
