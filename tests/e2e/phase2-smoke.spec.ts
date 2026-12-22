import { expect, test } from "@playwright/test";

test.describe("DineFlow Phase 2 — Table Management, QR & Guest Scan Smoke", () => {
  test("blocks unauthenticated access to /owner/tables and /owner/approvals", async ({ page }) => {
    await page.goto("/owner/tables");
    await expect(page.getByText(/Sign in required|Supabase Connection Required/i)).toBeVisible();

    await page.goto("/owner/approvals");
    await expect(page.getByText(/Sign in required|Supabase Connection Required/i)).toBeVisible();
  });

  test("renders guest QR scan landing page and handles invalid QR tokens gracefully", async ({
    page,
  }) => {
    await page.goto("/scan/invalid-token-value-for-e2e-verification-123456");
    await expect(page.getByText(/DineFlow/i)).toBeVisible();
    await expect(page.getByText(/QR Code Unavailable|Validating table QR code/i)).toBeVisible();
  });
});
