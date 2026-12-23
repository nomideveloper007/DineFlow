import { expect, test } from "@playwright/test";

test.describe("DineFlow Staff, Table Assignment & Kitchen Portal Boundaries", () => {
  test("blocks unauthenticated access to owner table assignments, staff dashboard, and kitchen dashboard", async ({
    page,
  }) => {
    for (const path of [
      "/owner/table-assignments",
      "/staff/dashboard",
      "/kitchen/dashboard",
    ]) {
      await page.goto(path);
      await expect(
        page.getByText(/Sign in required|Sign-In Required|Supabase Connection Required/i),
      ).toBeVisible();
    }
  });

  test("renders dedicated kitchen login portal", async ({ page }) => {
    await page.goto("/kitchen/login");
    await expect(page.getByRole("heading", { name: /Kitchen Display Portal/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Enter Kitchen Dashboard/i })).toBeVisible();
  });
});
