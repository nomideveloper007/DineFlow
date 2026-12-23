import { describe, expect, it } from "vitest";
import { ValidationError } from "@/lib/errors/app-error";
import {
  centsToNumericPrice,
  formatCurrency,
  nonNegativePriceSchema,
  parsePriceToCents,
} from "@/lib/validation/price";
import {
  detectImageMimeFromBytes,
  extractStoragePathFromPublicUrl,
  validateImageUploadPayload,
} from "@/modules/menu-images/image.service.server";
import { MAX_MENU_IMAGE_BYTES } from "@/modules/menu-images/image.types";
import { createModifierGroupSchema } from "@/modules/modifiers/modifier.schema";

describe("Phase 3 — Menu Validation, Exact Currency & Image Security Unit Tests", () => {
  it("parses and formats exact 2-decimal currency without floating-point drift", () => {
    expect(parsePriceToCents("19.99")).toBe(1999);
    expect(centsToNumericPrice(1999)).toBe(19.99);
    expect(formatCurrency(12.5)).toBe("PKR 12.50");

    expect(nonNegativePriceSchema.safeParse("14.95").success).toBe(true);
    expect(nonNegativePriceSchema.safeParse("-1.00").success).toBe(false);
    expect(nonNegativePriceSchema.safeParse("12.999").success).toBe(false);
  });

  it("enforces modifier group selection bounds (single/multiple, min/max, required)", () => {
    const restaurantId = "00000000-0000-4000-8000-000000000001";

    // Single selection with max > 1 must fail
    expect(
      createModifierGroupSchema.safeParse({
        restaurantId,
        name: "Crust",
        selectionType: "single",
        minSelections: 0,
        maxSelections: 2,
        isRequired: false,
      }).success,
    ).toBe(false);

    // Required group with minSelections 0 must fail
    expect(
      createModifierGroupSchema.safeParse({
        restaurantId,
        name: "Spice Level",
        selectionType: "single",
        minSelections: 0,
        maxSelections: 1,
        isRequired: true,
      }).success,
    ).toBe(false);

    // Valid multiple-selection group
    expect(
      createModifierGroupSchema.safeParse({
        restaurantId,
        name: "Extra Toppings",
        selectionType: "multiple",
        minSelections: 1,
        maxSelections: 4,
        isRequired: true,
      }).success,
    ).toBe(true);
  });

  it("validates real image magic bytes, rejects spoofed MIME types and oversized uploads", () => {
    const validPng = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const validJpeg = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    ]);
    const spoofedScript = new TextEncoder().encode("<svg onload=alert(1)></svg>");

    expect(detectImageMimeFromBytes(validPng)).toBe("image/png");
    expect(detectImageMimeFromBytes(validJpeg)).toBe("image/jpeg");
    expect(detectImageMimeFromBytes(spoofedScript)).toBeNull();

    expect(validateImageUploadPayload({ bytes: validPng, declaredMimeType: "image/png" })).toBe(
      "image/png",
    );

    // Spoofed PNG header with SVG content must fail
    expect(() =>
      validateImageUploadPayload({ bytes: spoofedScript, declaredMimeType: "image/png" }),
    ).toThrow(ValidationError);

    // Oversized image (>5 MB) must fail
    const oversized = new Uint8Array(MAX_MENU_IMAGE_BYTES + 1);
    oversized.set(validPng, 0);
    expect(() =>
      validateImageUploadPayload({ bytes: oversized, declaredMimeType: "image/png" }),
    ).toThrow(ValidationError);

    const extracted = extractStoragePathFromPublicUrl(
      "https://proj.supabase.co/storage/v1/object/public/menu-images/11111111-1111-4111-8111-111111111111/items/abc.png",
    );
    expect(extracted).toBe("11111111-1111-4111-8111-111111111111/items/abc.png");
  });
});
