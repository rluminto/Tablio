import { expect, type Page, test } from "@playwright/test";
import { mockAuthenticatedGraphQL, mockDashboardGraphQL } from "./helpers";

const viewports = [
  { name: "mobile", width: 390, height: 844 },
  { name: "desktop", width: 1280, height: 900 },
];

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const root = document.documentElement;
    return {
      clientWidth: root.clientWidth,
      scrollWidth: root.scrollWidth,
    };
  });

  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);
}

test.describe("responsive layout", () => {
  for (const viewport of viewports) {
    test(`dashboard, bill editor, and summary fit ${viewport.name} viewport`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });

      await mockDashboardGraphQL(page);
      await page.goto("/dashboard");
      await expect(page.getByRole("heading", { name: /Your bills/i })).toBeVisible();
      await expect(page.getByRole("main").getByRole("button", { name: /new bill/i })).toBeVisible();
      await expectNoHorizontalOverflow(page);

      await mockAuthenticatedGraphQL(page);
      await page.goto("/bill/bill-1");
      await expect(page.getByRole("heading", { name: "Team Dinner" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Refresh bill" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Add item" })).toBeVisible();
      await expectNoHorizontalOverflow(page);

      await page.goto("/bill/bill-1/summary");
      await expect(page.getByRole("heading", { name: "Team Dinner" })).toBeVisible();
      await expect(page.getByText("Who pays whom")).toBeVisible();
      await expect(page.getByText("Bill total")).toBeVisible();
      await expectNoHorizontalOverflow(page);
    });
  }
});
