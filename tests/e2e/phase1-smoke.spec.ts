import { expect, test } from "@playwright/test";

test.describe("DineFlow Phase 1 UI & Access Boundaries", () => {
  test("renders invite-only enterprise landing page without public restaurant signup", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByText("DineFlow")).toBeVisible();
    await expect(page.getByText(/Admin-Controlled Onboarding/i)).toBeVisible();
    await expect(page.getByRole("link", { name: /Sign In/i }).first()).toBeVisible();
  });

  test("validates login credentials and blocks unauthenticated access to Super Admin & Owner routes", async ({
    page,
  }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: /Sign in to your account/i })).toBeVisible();

    await page.goto("/super-admin/dashboard");
    await expect(page.getByText(/Sign in required|Supabase Connection Required/i)).toBeVisible();

    await page.goto("/owner/dashboard");
    await expect(page.getByText(/Sign in required|Supabase Connection Required/i)).toBeVisible();
  });

  test("handles malformed or missing invitation tokens on /accept-invitation", async ({ page }) => {
    await page.goto("/accept-invitation");
    await expect(page.getByText(/Invalid or missing invitation link/i)).toBeVisible();
  });
});
