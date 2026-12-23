import { expect, test } from "@playwright/test";

test.describe("DineFlow Phase 5 — Kitchen Dashboard Access Boundaries", () => {
  test("blocks unauthenticated access to /owner/kitchen", async ({ page }) => {
    await page.goto("/owner/kitchen");
    await expect(page.getByText(/Sign in required|Supabase Connection Required/i)).toBeVisible();
  });
});
