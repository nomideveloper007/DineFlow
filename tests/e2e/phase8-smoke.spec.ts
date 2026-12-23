import { expect, test } from "@playwright/test";

test.describe("DineFlow Phase 8 — Super Admin & Owner Billing Access Boundaries", () => {
  test("blocks unauthenticated access to Phase 8 admin and owner subscription routes", async ({
    page,
  }) => {
    for (const path of [
      "/super-admin/plans",
      "/super-admin/subscriptions",
      "/super-admin/audit-logs",
      "/owner/subscription",
    ]) {
      await page.goto(path);
      await expect(page.getByText(/Sign in required|Supabase Connection Required/i)).toBeVisible();
    }
  });
});
