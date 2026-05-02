import { test, expect, BrowserContext } from '@playwright/test';

// Use a shared timestamp to keep the two users unique but related to this test run.
const executionId = Date.now();
const aliceEmail = `alice_${executionId}@example.com`;
const bobEmail = `bob_${executionId}@example.com`;
const password = "SecurePassword@123!";

async function registerAndLogin(context: BrowserContext, email: string, name: string) {
  const page = await context.newPage();
  await page.goto('/auth');

  // Toggle to sign up
  await page.getByRole('button', { name: /^sign up$/i }).click();

  await page.getByPlaceholder(/you@example.com/i).fill(email);
  await page.getByPlaceholder(/Minimum 8 characters/i).fill(password);
  await page.getByPlaceholder(/Your display name/i).fill(name);
  
  await page.getByRole('button', { name: 'Create account' }).click();

  // Wait for Dashboard to appear indicating successful login
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });
  await expect(page.getByRole('heading', { name: /your bills/i })).toBeVisible({ timeout: 15000 });
  
  return page;
}

test('Comprehensive User Flow: Auth, Friends, Groups, and Splitting a Bill', async ({ browser }) => {
  // --- 1. Alice signs up ---
  const aliceContext = await browser.newContext();
  const alicePage = await registerAndLogin(aliceContext, aliceEmail, 'Alice');

  // --- 2. Bob signs up ---
  const bobContext = await browser.newContext();
  const bobPage = await registerAndLogin(bobContext, bobEmail, 'Bob');

  // --- 3. Alice sends Bob a friend request ---
  await alicePage.getByRole('link', { name: 'Friends' }).click();
  await expect(alicePage.locator('h1')).toContainText('Friends');
  
  await alicePage.getByPlaceholder(/friend@example.com/i).fill(bobEmail);
  await alicePage.getByRole('button', { name: /send request/i }).click();
  
  // Wait for the success toast
  await expect(alicePage.locator('text=Friend request sent!')).toBeVisible();

  // --- 4. Bob accepts the friend request ---
  await bobPage.getByRole('link', { name: 'Friends' }).click();
  // Bob should see a pending request from Alice
  await expect(bobPage.locator(`text=${aliceEmail}`)).toBeVisible();
  
  // Bob clicks the checkmark/accept button. Locating by class 'ghost small' where it is not danger
  await bobPage.getByRole('button', { name: 'Accept friend request' }).first().click();
  
  await expect(bobPage.locator('text=Friend request accepted!')).toBeVisible();

  // --- 5. Alice creates a Group ---
  await alicePage.getByRole('link', { name: 'Groups' }).click();
  await expect(alicePage.getByRole('heading', { name: /organize recurring splits/i })).toBeVisible();

  await alicePage.getByPlaceholder(/Weekend trip/i).fill('E2E Group Trip');
  await alicePage.getByRole('button', { name: 'Create group' }).click();

  // Wait for the group to be created
  await expect(alicePage.locator('.group-card-name', { hasText: 'E2E Group Trip' })).toBeVisible({ timeout: 15000 });

  // Add a guest member so the bill has someone to split with.
  await alicePage.getByLabel('Select group').selectOption({ index: 1 });
  await alicePage.getByLabel('Member name').fill('Charlie');
  await alicePage.getByRole('button', { name: 'Add member' }).click();
  await expect(alicePage.locator('.participant-name', { hasText: 'Charlie' })).toBeVisible({ timeout: 15000 });

  // --- 6. Alice creates a new Bill in the group ---
  await alicePage.getByRole('link', { name: 'Dashboard', exact: true }).click();
  await alicePage.getByRole('main').getByRole('button', { name: /new bill/i }).click();
  
  await alicePage.getByPlaceholder('e.g. Dinner at Luigi\'s').fill('Test E2E Bill');
  
  // Select the group because we created one! (Select by index to avoid label match issues)
  await alicePage.locator('select').selectOption({ index: 1 });

  await alicePage.getByRole('button', { name: 'Create Bill' }).click({ force: true });

  // We should be redirected to the Bill Details page
  await expect(alicePage).toHaveURL(/\/bill\/[a-zA-Z0-9_-]+/);
  await expect(alicePage.locator('h1', { hasText: 'Test E2E Bill' })).toBeVisible();

  // --- 7. Alice adds an item to the Bill ---
  await alicePage.getByPlaceholder(/Item name/i).fill('Dinner');
  await alicePage.getByRole('spinbutton', { name: 'Price' }).fill('55.00');
  await alicePage.locator('button[aria-label="Add item"]').click();

  // Verify item showed up (heading 4)
  await expect(alicePage.locator('h4', { hasText: 'Dinner' })).toBeVisible();

  // Add tax to cover adjustment behavior too.
  await alicePage.getByRole('spinbutton', { name: 'Tax amount' }).fill('4.40');
  await alicePage.getByRole('spinbutton', { name: 'Tax amount' }).press('Enter');

  // --- 8. Alice goes to Summary & Settles Up ---
  await alicePage.locator('.continue-to-summary-btn').click();
  
  // Verify summary loads
  await expect(alicePage).toHaveURL(/.*summary/);
  await expect(alicePage.getByRole('heading', { name: 'Test E2E Bill' })).toBeVisible();
  await expect(alicePage.getByText('Who pays whom')).toBeVisible();
  await expect(alicePage.getByText('Charlie').first()).toBeVisible();

  // Alice is the payer, so she can close the bill after reviewing the payback plan.
  await alicePage.getByRole('button', { name: /settle anyway/i }).click();
  await alicePage.getByRole('button', { name: 'Mark as settled' }).click();
  
  // Verify it says settled
  await expect(alicePage.getByText('Settled', { exact: true })).toBeVisible({ timeout: 15000 });
});
