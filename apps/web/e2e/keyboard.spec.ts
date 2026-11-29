import { expect, test } from "@playwright/test";
import { mockDashboardGraphQL } from "./helpers";

test.describe("keyboard accessibility", () => {
  test("skip link moves focus to main content", async ({ page }) => {
    await page.goto("/");

    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();

    await page.keyboard.press("Enter");
    await expect(page.locator("#main-content")).toBeFocused();
  });

  test("command palette opens, focuses search, and closes from the keyboard", async ({ page }) => {
    await mockDashboardGraphQL(page);
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: /Your bills/i })).toBeVisible();

    await page.keyboard.press("ControlOrMeta+K");
    await expect(page.getByRole("dialog", { name: "Command menu" })).toBeVisible();
    await expect(page.getByPlaceholder("Search actions, pages, and shortcuts...")).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Command menu" })).toBeHidden();
  });

  test("create bill dialog receives focus and closes with Escape", async ({ page }) => {
    await mockDashboardGraphQL(page);
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: /Your bills/i })).toBeVisible();

    await page.getByRole("main").getByRole("button", { name: /new bill/i }).click();
    await expect(page.getByRole("dialog", { name: "New Bill" })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Title" })).toBeFocused();
    await expect(page.getByLabel("Currency")).toHaveValue("USD");
    await page.getByLabel("Currency").selectOption("EUR");
    await expect(page.getByLabel("Currency")).toHaveValue("EUR");

    await page.getByRole("button", { name: "Close" }).focus();
    await page.keyboard.press("Shift+Tab");
    await expect(page.getByRole("button", { name: "Create Bill" })).toBeFocused();

    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Close" })).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "New Bill" })).toBeHidden();
    await expect(page.getByRole("main").getByRole("button", { name: /new bill/i })).toBeFocused();
  });
});
