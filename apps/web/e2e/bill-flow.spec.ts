import { test, expect } from '@playwright/test';

test('landing page has expected title and basic flow', async ({ page }) => {
  // Go to root
  await page.goto('/');

  // Expect title
  await expect(page).toHaveTitle(/Tablio/i);

  // Validate the main hero texts
  await expect(page.locator('h1')).toContainText(/split/i);

  // Check CTA and auth entry presence
  await expect(page.getByRole('button', { name: /get started/i })).toBeVisible();
  const signInLink = page.getByRole('link', { name: /sign in/i }).first();
  await expect(signInLink).toBeVisible();

  // Click leads to auth page
  await signInLink.click();
  await expect(page.url()).toContain('/auth');
  
  // Fill sample sign up
  await page.getByLabel('Email').fill('test-e2e@example.com');
  await page.getByRole('textbox', { name: 'Password' }).fill('Test@12345');
});
