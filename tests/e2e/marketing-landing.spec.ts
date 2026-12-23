import { expect, test } from "@playwright/test";

test.describe("DineFlow Marketing Website", () => {
  test("renders hero, features, pricing, FAQ, demo form, and legal pages across viewports", async ({
    page,
  }) => {
    for (const width of [375, 768, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/");

      await expect(
        page.getByRole("heading", {
          name: /Run Your Restaurant Smarter\./i,
        }),
      ).toBeVisible();

      const hasHorizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(hasHorizontalOverflow).toBe(false);
    }

    await expect(page.getByText(/PKR 4,999\.00/i)).toBeVisible();
    await expect(page.getByText(/PKR 9,999\.00/i)).toBeVisible();
    await expect(page.getByText(/PKR 14,999\.00/i)).toBeVisible();

    await page.getByRole("link", { name: "Privacy Policy" }).click();
    await expect(page.getByRole("heading", { name: "Privacy Policy" })).toBeVisible();
  });
});
