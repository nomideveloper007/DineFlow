import { expect, test } from "@playwright/test";

test.describe("DineFlow Phase 6 — Cash Payments & Digital Receipts Access Boundaries", () => {
  test("blocks unauthenticated access to /owner/payments and /owner/receipts/:paymentId", async ({
    page,
  }) => {
    await page.goto("/owner/payments");
    await expect(page.getByText(/Sign in required|Supabase Connection Required/i)).toBeVisible();

    await page.goto("/owner/receipts/00000000-0000-4000-8000-000000000001");
    await expect(page.getByText(/Sign in required|Supabase Connection Required/i)).toBeVisible();
  });
});
