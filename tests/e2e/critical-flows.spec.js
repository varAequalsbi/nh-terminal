import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.title.includes('new member')) return;
  await page.goto('/login');
  await page.getByRole('button', { name: 'Use Demo Account' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('admin navigates core data areas and logs out', async ({ page }) => {
  await expect(page.getByText('No recent announcements.')).toBeVisible();
  await expect(page.getByText('Illustrative sample sentiment')).toBeVisible();
  await page.getByRole('button', { name: 'Signal', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'SIGNALS', exact: true })).toBeVisible();
  await expect(page.getByText(/Sample signals are historical examples/)).toBeVisible();
  await page.getByRole('button', { name: 'Market', exact: true }).click();
  await expect(page).toHaveURL(/\/market/);
  await expect(page.getByRole('heading', { name: 'MARKET', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Outlook' }).click();
  await expect(page.getByText(/Sample outlook and sentiment for preview/)).toBeVisible();
  await page.getByRole('button', { name: 'Research' }).click();
  await expect(page.getByText(/Sample market commentary for preview/)).toBeVisible();
  await page.getByRole('button', { name: 'Kalender' }).click();
  await expect(page.getByText(/Historical sample events for preview/)).toBeVisible();
  const desktop = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 700 });
  const search = page.getByRole('textbox', { name: 'Search calendar events' });
  const country = page.getByRole('combobox', { name: 'Filter by country' });
  const impact = page.getByRole('combobox', { name: 'Filter by impact' });
  await expect(search).toBeVisible();
  await expect(country).toBeVisible();
  await expect(impact).toBeVisible();
  const [searchBox, countryBox, impactBox] = await Promise.all([
    search.boundingBox(),
    country.boundingBox(),
    impact.boundingBox(),
  ]);
  expect(searchBox.y + searchBox.height).toBeLessThan(countryBox.y);
  expect(countryBox.y).toBe(impactBox.y);
  await page.setViewportSize(desktop);
  await page.getByRole('button', { name: 'Community', exact: true }).click();
  await expect(page).toHaveURL(/\/community/);
  await page.getByRole('button', { name: 'Profile', exact: true }).click();
  await expect(page).toHaveURL(/\/profile/);
  await page.getByRole('button', { name: /settings/i }).click();
  await expect(page).toHaveURL(/\/settings/);
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Logout' }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test('admin publishes a signal with validated trade levels', async ({ page }) => {
  const analysis = `Playwright validated signal ${Date.now()}`;
  await page.goto('/signal');
  await page.getByRole('button', { name: /add signal/i }).click();
  await page.getByLabel('Symbol').selectOption('EURUSD');
  await page.getByLabel('Entry').fill('1.1000');
  await page.getByLabel('Stop Loss').fill('1.0900');
  await page.getByLabel('TP 1').fill('1.1100');
  await page.getByLabel('Analysis').fill(analysis);
  await page.getByRole('button', { name: /review signal/i }).click();
  await expect(page.getByText('Review before publishing')).toBeVisible();
  await page.getByRole('button', { name: /confirm publish/i }).click();
  await expect(page.getByRole('dialog', { name: 'New signal' })).toBeHidden();
  await expect(page.getByText('Signal published.')).toBeVisible();
  await page.getByRole('button', { name: 'TEAM EXPERT' }).click();
  await page.locator('.signal-card').filter({ hasText: analysis }).click();
  await expect(page.getByText(/Published by/)).toBeVisible();
  await page.getByRole('button', { name: 'Close signal', exact: true }).click();
  await page.getByLabel('Executed exit price').fill('1.0950');
  await page.getByLabel('Reason or closing note').fill('Closed after setup changed');
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByText('Result: loss · -50 Pips')).toBeVisible();
  await page.getByRole('button', { name: 'Archive', exact: true }).click();
  await page.getByLabel('Reason for archive').fill('Browser test cleanup');
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByText('Signal archived. Its history was preserved.')).toBeVisible();
  await page.getByRole('button', { name: 'Archived', exact: true }).click();
  await page.locator('.signal-card').filter({ hasText: analysis }).click();
  await expect(page.getByText(/Archived: Browser test cleanup/)).toBeVisible();
});

test('admin can review an expert signal on a phone-sized screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/signal');
  const addSignal = page.getByRole('button', { name: /add signal/i });
  const dialog = page.getByRole('dialog', { name: 'New signal' });
  await addSignal.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(addSignal).toBeFocused();
  await addSignal.click();
  await page.getByLabel('Symbol').selectOption('EURUSD');
  await page.getByLabel('Entry').fill('1.1000');
  await page.getByLabel('Stop Loss').fill('1.0900');
  await page.getByLabel('TP 1').fill('1.1100');
  await page.getByLabel('Analysis').fill('Mobile review');
  await page.getByRole('button', { name: /review signal/i }).click();
  await expect(page.getByText('Review before publishing')).toBeVisible();
  const viewportFits = await dialog.evaluate(
    (element) => element.scrollWidth <= element.clientWidth
  );
  expect(viewportFits).toBe(true);
  await expect(dialog.getByRole('button', { name: /confirm publish/i })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close signal form' }).click();
  await expect(dialog).toBeHidden();
});

test('admin sees the pending Live Trade setup without technical controls', async ({ page }) => {
  await page.goto('/community?tab=live');
  await expect(page.getByRole('status')).toContainText('Live stream setup pending');
  await expect(page.getByText('No video is being shared right now')).toBeVisible();
  await expect(page.getByLabel('Cloudflare Stream Live Input ID')).toHaveCount(0);
});

test('new member verifies email and cannot see admin publishing controls', async ({ page }) => {
  const email = `browser-${Date.now()}@nhterminal.local`;
  await page.goto('/signup');
  await page.getByLabel('Name').fill('Browser Member');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('BrowserPass123!');
  await page.getByLabel('Confirm password').fill('BrowserPass123!');
  const registrationResponse = page.waitForResponse((response) =>
    response.url().endsWith('/auth/register')
  );
  await page.getByRole('button', { name: 'Sign Up' }).click();
  const registration = await (await registrationResponse).json();
  await expect(page).toHaveURL(/\/verify-email/);
  await page.goto(
    `/verify-email?token=${encodeURIComponent(registration.developmentVerificationToken)}`
  );
  await expect(page.getByText('Email verified. You can now sign in.')).toBeVisible();
  await page.getByRole('link', { name: 'Continue to Login' }).click();
  await page.getByLabel('Email').fill(email);
  await page.locator('input[name="password"]').fill('BrowserPass123!');
  await page.getByRole('button', { name: 'Log In' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto('/signal');
  await expect(page.getByRole('button', { name: /add signal/i })).toHaveCount(0);
  await page.goto('/community?tab=info');
  await expect(page.getByRole('button', { name: /create announcement/i })).toHaveCount(0);
  await page.goto('/community?tab=live');
  await expect(page.getByLabel('Cloudflare Stream Live Input ID')).toHaveCount(0);
  await page.goto('/community?tab=chat');
  await page.setViewportSize({ width: 390, height: 700 });
  const conversations = page.getByRole('heading', { name: 'Conversations' });
  await expect(conversations).toBeVisible();
  await expect(page.getByRole('button', { name: 'Moderation' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Contact admin' }).click();
  await expect(conversations).toBeHidden();
  await expect(page.getByText('No messages yet.')).toBeVisible();
  await page.getByPlaceholder('Write a message...').fill('Test message to admin');
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.locator('.bubble.sent', { hasText: 'Test message to admin' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to conversations' }).click();
  await expect(conversations).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Message' })).toBeHidden();
});

test('admin opens an image post, comments, and removes it through moderation', async ({ page }) => {
  await page.goto('/community?tab=forum');
  const composer = page.locator('textarea').first();
  const body = `Playwright forum post ${Date.now()}`;
  await composer.fill(body);
  await page.getByLabel('Photo', { exact: true }).setInputFiles('designpng/Market-Chart.png');
  await expect(page.getByAltText('Photo preview')).toBeVisible();
  await page.getByRole('button', { name: 'Post', exact: true }).click();
  const card = page.locator('.member-card').filter({ hasText: body });
  await card.getByRole('link', { name: new RegExp(body) }).click();
  await expect(page.getByRole('heading', { name: body })).toBeVisible();
  const postUrl = page.url();
  await page.reload();
  const image = page.locator('.forum-reading-post img');
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate((element) => element.naturalWidth)).toBeGreaterThan(0);
  await page.getByPlaceholder('Write a comment…').fill('Checking the discussion below the image');
  await page.getByRole('button', { name: 'Send comment' }).click();
  await expect(page.getByText('Checking the discussion below the image')).toBeVisible();
  await page.getByRole('button', { name: 'Back to forum' }).click();
  await expect(card.getByRole('link', { name: '1 comment' })).toBeVisible();
  await card.getByRole('button', { name: 'Report post' }).click();
  const dialog = page.getByRole('dialog', { name: 'Submit a report' });
  await dialog.getByRole('radio', { name: 'Scam' }).check();
  await dialog.getByRole('textbox', { name: 'Details (optional)' }).fill('Review this chart');
  await dialog.getByRole('button', { name: 'Send report' }).click();
  await expect(card.getByText('Report sent')).toBeVisible();
  await page.getByRole('button', { name: 'Moderation' }).click();
  const report = page.locator('.forum-report-card').filter({ hasText: body });
  await expect(report.getByText('Report details: Review this chart')).toBeVisible();
  await report.getByRole('button', { name: 'Remove content' }).click();
  await report.getByRole('button', { name: 'Confirm removal' }).click();
  await expect(report).toHaveCount(0);
  await page.getByLabel('Status').selectOption('removed');
  await expect(report.getByText('Content removed', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Forum', exact: true }).click();
  await expect(card).toHaveCount(0);
  await page.goto(postUrl);
  await expect(page.getByRole('heading', { name: 'Post unavailable' })).toBeVisible();
});
