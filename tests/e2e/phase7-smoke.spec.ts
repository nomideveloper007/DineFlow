import { expect, test } from "@playwright/test";

test.describe("DineFlow Phase 7 — Reports & Analytics Access Boundaries", () => {
  test("blocks unauthenticated access to /owner/reports", async ({ page }) => {
    await page.goto("/owner/reports");
    await expect(page.getByText(/Sign in required|Supabase Connection Required/i)).toBeVisible();
  });
});
