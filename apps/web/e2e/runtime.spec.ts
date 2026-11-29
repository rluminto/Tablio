import { expect, test } from "@playwright/test";
import { mockAuthenticatedGraphQL, mockDashboardGraphQL, mockPublicGraphQL } from "./helpers";

test.describe("runtime health", () => {
  test("key routes render without page errors or console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });

    await mockPublicGraphQL(page);
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Split bills/i })).toBeVisible();

    await page.goto("/auth");
    await expect(page.getByText(/Welcome back/i)).toBeVisible();

    await page.unroute("**/graphql");
    await mockDashboardGraphQL(page);
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: /Your bills/i })).toBeVisible();

    await page.unroute("**/graphql");
    await mockAuthenticatedGraphQL(page);
    await page.goto("/bill/bill-1");
    await expect(page.getByRole("heading", { name: "Team Dinner" })).toBeVisible();

    await page.goto("/bill/bill-1/summary");
    await expect(page.getByRole("heading", { name: "Team Dinner" })).toBeVisible();

    expect(errors).toEqual([]);
  });
});
