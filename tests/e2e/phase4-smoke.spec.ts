import { expect, test } from "@playwright/test";

test.describe("DineFlow Phase 4 — Customer Ordering Access Boundaries", () => {
  test("requires a verified guest table session to browse /order or view order confirmations", async ({
    page,
  }) => {
    await page.goto("/order");
    await expect(page.getByText(/Table Session Required/i)).toBeVisible();

    await page.goto("/order/00000000-0000-4000-8000-000000000001");
    await expect(page.getByText(/Order Unavailable/i)).toBeVisible();
  });
});
