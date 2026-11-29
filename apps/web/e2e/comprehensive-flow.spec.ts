import { test, expect, BrowserContext } from '@playwright/test';

test.skip(
  process.env.RUN_LIVE_E2E !== "true",
  "Set RUN_LIVE_E2E=true with a migrated DATABASE_URL to run the live API/database flow.",
);
test.describe.configure({ timeout: 60_000 });

// Use a shared timestamp to keep the two users unique but related to this test run.
const executionId = Date.now();
const aliceEmail = `alice_${executionId}@example.com`;
const bobEmail = `bob_${executionId}@example.com`;
const password = "SecurePassword@123!";

async function registerAndLogin(context: BrowserContext, email: string, name?: string) {
  const page = await context.newPage();
  await page.goto('/auth');

  // Toggle to sign up
  await page.getByRole('button', { name: /^sign up$/i }).click();

  await page.getByPlaceholder(/you@example.com/i).fill(email);
  await page.getByPlaceholder(/Minimum 8 characters/i).fill(password);
  if (name) await page.getByPlaceholder(/Your display name/i).fill(name);
  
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

  // --- 2. Bob signs up without an optional name ---
  const bobContext = await browser.newContext();
  const bobPage = await registerAndLogin(bobContext, bobEmail);
  await bobPage.reload();
  await expect(bobPage.getByRole('heading', { name: /your bills/i })).toBeVisible();
  await bobPage.getByRole('button', { name: 'Log out', exact: true }).click();
  await expect(bobPage).toHaveURL(/\/auth$/);
  await bobPage.getByLabel('Email', { exact: true }).fill(bobEmail);
  await bobPage.getByLabel('Password', { exact: true }).fill('wrong-password');
  await bobPage.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(bobPage.getByText(/invalid email or password|invalid credentials/i)).toBeVisible();
  await bobPage.getByLabel('Password', { exact: true }).fill(password);
  await bobPage.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(bobPage).toHaveURL(/\/dashboard$/);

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
  await expect(alicePage.getByRole('heading', { name: 'Your groups' })).toBeVisible();
  await alicePage.getByRole('button', { name: 'New group' }).click();

  await alicePage.getByPlaceholder(/Weekend trip/i).fill('E2E Group Trip');
  await alicePage.getByRole('button', { name: 'Create group' }).click();

  // Wait for the group to be created
  await expect(alicePage.getByRole('heading', { name: 'E2E Group Trip' })).toBeVisible({ timeout: 15000 });

  // Add a guest member so the bill has someone to split with.
  await alicePage.getByLabel('Guest name').fill('Charlie');
  await alicePage.getByRole('button', { name: 'Add guest' }).click();
  await expect(alicePage.locator('.participant-name', { hasText: 'Charlie' })).toBeVisible({ timeout: 15000 });

  await alicePage.getByRole('button', { name: 'Create invite code' }).click();
  const codeField = alicePage.getByRole('textbox', { name: 'Invite code for E2E Group Trip' });
  await expect(codeField).toBeVisible();
  const code = await codeField.inputValue();
  await bobPage.getByRole('link', { name: 'Groups' }).click();
  await bobPage.getByRole('button', { name: 'Join a group' }).click();
  await bobPage.getByLabel('Group invite code').fill(code);
  await bobPage.getByRole('button', { name: 'Join group' }).click();
  await expect(bobPage.getByRole('heading', { name: 'E2E Group Trip' })).toBeVisible();

  // --- 6. Alice creates a new Bill in the group ---
  await alicePage.getByRole('main').getByRole('button', { name: 'New bill', exact: true }).click();
  
  await alicePage.getByPlaceholder('e.g. Dinner at Luigi\'s').fill('Test E2E Bill');
  
  await expect(alicePage.getByLabel(/Group \(optional\)/i).locator('option:checked')).toHaveText('E2E Group Trip (3 people)');

  await alicePage.getByRole('button', { name: 'Create Bill' }).click();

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
  await expect(alicePage.getByText('Adjustments updated!')).toBeVisible();

  // --- 8. Alice goes to Summary & Settles Up ---
  await alicePage.locator('.continue-to-summary-btn').click();
  
  // Verify summary loads
  await expect(alicePage).toHaveURL(/.*summary/);
  await expect(alicePage.getByRole('heading', { name: 'Test E2E Bill' })).toBeVisible();
  await expect(alicePage.getByText('Who pays whom')).toBeVisible();
  await expect(alicePage.getByText('Charlie').first()).toBeVisible();
  await expect(alicePage.locator('.summary-total-card .bill-summary-card-header strong')).toHaveText('$59.40');
  await expect(alicePage.locator('.summary-breakdown-total strong')).toHaveCount(3);
  const balances = await alicePage.locator('.summary-breakdown-total strong').allTextContents();
  expect(balances.sort()).toEqual(['$19.79', '$19.80', '$19.81']);
  const debtorBalances = await alicePage.locator('.summary-breakdown-card')
    .filter({ hasText: 'Owes share' }).locator('.summary-breakdown-total strong').allTextContents();
  await expect(alicePage.locator('.settlement-flow-amount')).toHaveCount(2);
  expect((await alicePage.locator('.settlement-flow-amount').allTextContents()).sort()).toEqual(debtorBalances.sort());

  await alicePage.getByRole('button', { name: 'Confirm my share' }).click();
  await expect(alicePage.getByRole('button', { name: 'Undo confirmation' })).toBeVisible();

  // Alice is the payer, so she can close the bill after reviewing the payback plan.
  await alicePage.getByRole('button', { name: /settle anyway/i }).click();
  await alicePage.getByRole('button', { name: 'Mark as settled' }).click();
  
  // Verify it says settled
  await expect(alicePage.getByText('Settled', { exact: true })).toBeVisible({ timeout: 15000 });
  await aliceContext.close();
  await bobContext.close();
});

test('one-click demos start with private, editable examples', async ({ browser }) => {
  const first = await browser.newContext();
  const second = await browser.newContext();
  const firstPage = await first.newPage();
  const secondPage = await second.newPage();
  for (const page of [firstPage, secondPage]) {
    await page.goto('/auth');
    await page.getByRole('button', { name: 'Try demo account' }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByText('Dinner at Juniper', { exact: true })).toBeVisible();
    await expect(page.getByText('First-night groceries', { exact: true })).toBeVisible();
  }

  await firstPage.getByText('Dinner at Juniper', { exact: true }).click();
  await firstPage.getByRole('link', { name: 'Edit bill', exact: true }).click();
  const billUrl = firstPage.url();
  await firstPage.getByRole('button', { name: 'Rename bill Dinner at Juniper' }).click();
  await firstPage.getByRole('textbox', { name: 'Bill title' }).fill('My demo dinner');
  await firstPage.getByRole('textbox', { name: 'Bill title' }).press('Enter');
  await expect(firstPage.getByText('My demo dinner', { exact: true })).toBeVisible();
  await expect(secondPage.getByText('Dinner at Juniper', { exact: true })).toBeVisible();
  await secondPage.goto(billUrl);
  await expect(secondPage.getByText('You do not have access to this bill')).toBeVisible();
  await first.close();
  await second.close();
});

for (const mobile of [false, true]) {
  test(`preloaded receipts reach settlement on ${mobile ? 'mobile' : 'desktop'}`, async ({ browser }) => {
    const context = await browser.newContext(mobile ? {
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    } : { viewport: { width: 1366, height: 900 } });
    const page = await context.newPage();
    const scans: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/api/receipts/scan') scans.push(request.method());
    });
    try {
      await page.goto('/');
      await page.getByRole('button', { name: 'Try the demo' }).click();
      const examples = page.getByRole('region', { name: 'Try a receipt' });
      const deli = examples.getByRole('link', { name: 'Deli lunch One-cent difference' });
      await expect(deli).toBeVisible();
      if (mobile) await deli.tap();
      else {
        await deli.focus();
        await page.keyboard.press('Enter');
      }

      const receipt = page.getByRole('region', { name: 'Preloaded receipt' });
      await expect(receipt).toBeFocused();
      await expect(page.getByText('No items yet', { exact: true })).toBeHidden();
      await expect(page.getByText('Current total', { exact: true })).toBeHidden();
      const mismatch = receipt.getByText(/differs from the grand total by \$0\.01/);
      await expect(mismatch).toBeInViewport();
      const warningBounds = await mismatch.boundingBox();
      const navigationBounds = await page.locator('.app-topbar').boundingBox();
      expect(warningBounds!.y).toBeGreaterThanOrEqual(navigationBounds!.y + navigationBounds!.height);
      const totals = receipt.locator('.receipt-comparison');
      await expect(totals).toContainText('Printed total');
      await expect(totals).toContainText('$23.21');
      await expect(totals).toContainText('Calculated total');
      await expect(totals).toContainText('$23.20');
      await expect(totals).toContainText('Difference');
      await expect(totals).toContainText('$0.01');
      const add = receipt.getByRole('button', { name: 'Add receipt to bill' });
      await expect(add).toBeDisabled();
      const total = receipt.getByRole('textbox', { name: 'Grand total' });
      if (!mobile) {
        await page.keyboard.press('Tab');
        await expect(total).toBeFocused();
      }
      await total.fill('23.20');
      await expect(receipt.getByText('Receipt totals balance.')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await add.click();
      const added = receipt.getByText('Receipt added to the bill.');
      await expect(added).toBeFocused();
      const summary = receipt.getByRole('button', { name: 'See who pays whom' });
      if (mobile) await summary.tap();
      else {
        await page.keyboard.press('Tab');
        await expect(summary).toBeFocused();
        await page.keyboard.press('Enter');
      }
      await expect(page.getByText('Who pays whom')).toBeVisible();
      await expect(page.locator('.summary-total-card .bill-summary-card-header strong')).toHaveText('$23.20');
      await expect(page.locator('.settlement-flow-amount')).toHaveCount(2);
      await page.reload();
      await expect(page.locator('.summary-total-card .bill-summary-card-header strong')).toHaveText('$23.20');

      await page.goto('/dashboard');
      await expect(examples.getByRole('link', { name: 'Deli lunch Receipt added' })).toHaveAttribute('href', /\/summary$/);
      await examples.getByRole('link', { name: 'Coffee run Totals balance' }).click();
      await expect(receipt.getByText('Receipt totals balance.')).toBeVisible();
      await expect(total).toHaveValue('18.47');
      await add.click();
      await summary.click();
      await expect(page.locator('.summary-total-card .bill-summary-card-header strong')).toHaveText('$18.47');
      expect(scans).toEqual([]);
    } finally {
      await context.close();
    }
  });
}
