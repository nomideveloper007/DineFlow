import { expect, test } from "@playwright/test";

test.describe("DineFlow Phase 3 — Menu Management Access Boundaries", () => {
  test("blocks unauthenticated access to all menu management screens", async ({ page }) => {
    for (const path of [
      "/owner/menu",
      "/owner/menu/categories",
      "/owner/menu/items",
      "/owner/menu/modifiers",
      "/owner/menu/availability",
      "/owner/menu/preview",
    ]) {
      await page.goto(path);
      await expect(page.getByText(/Sign in required|Supabase Connection Required/i)).toBeVisible();
    }
  });
});
