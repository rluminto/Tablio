import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { mockAuthenticatedGraphQL } from "./helpers";

const publicRoutes = [
  { name: "landing page", path: "/" },
  { name: "auth page", path: "/auth" },
  { name: "forgot password page", path: "/auth/forgot-password" },
  { name: "reset password page", path: "/auth/reset-password" },
  { name: "verify email page", path: "/auth/verify-email" },
];

async function expectNoAxeViolations(page: Page) {
  await page.addStyleTag({
    content: `
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
        scroll-behavior: auto !important;
      }
    `,
  });

  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();

  expect(results.violations).toEqual([]);
}

test.describe("accessibility", () => {
  test.describe.configure({ mode: "serial" });
  test.use({ reducedMotion: "reduce" });

  for (const route of publicRoutes) {
    test(`${route.name} has no automated WCAG violations`, async ({ page }) => {
      await page.goto(route.path);
      await page.waitForLoadState("networkidle");

      await expectNoAxeViolations(page);
    });
  }

  test("bill editor has no automated WCAG violations", async ({ page }) => {
    await mockAuthenticatedGraphQL(page);

    await page.goto("/bill/bill-1");
    await expect(page.getByRole("heading", { name: "Team Dinner" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Refresh bill" })).toBeVisible();

    await expectNoAxeViolations(page);
  });

  test("bill summary has no automated WCAG violations", async ({ page }) => {
    await mockAuthenticatedGraphQL(page);

    await page.goto("/bill/bill-1/summary");
    await expect(page.getByRole("heading", { name: "Team Dinner" })).toBeVisible();
    await expect(page.getByText("Who pays whom")).toBeVisible();

    await expectNoAxeViolations(page);
  });
});
