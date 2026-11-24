import { expect, test } from '@playwright/test';

test.skip(
  process.env.VITE_DEMO_PREVIEW !== 'true',
  'Runs only for the database-free client preview'
);

test('client can explore the preview without a backend database', async ({ page }) => {
  const backendRequests = [];
  page.on('request', (request) => {
    if (request.url().includes('127.0.0.1:3188')) backendRequests.push(request.url());
  });
  await page.goto('/login');
  await expect(page.locator('.client-preview-banner')).toContainText('Client preview');
  await page.getByRole('button', { name: 'Admin', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText('Illustrative sample sentiment')).toBeVisible();

  await page.getByRole('button', { name: 'Signal', exact: true }).click();
  await page.getByRole('button', { name: 'TEAM EXPERT' }).click();
  await expect(page.getByRole('heading', { name: 'SIGNALS', exact: true })).toBeVisible();
  await expect(page.locator('.signal-card').first()).toBeVisible();
  await page.getByRole('button', { name: /add signal/i }).click();
  await page.getByLabel('Symbol').selectOption('EURUSD');
  await page.getByLabel('Order type').selectOption('limit');
  await page.getByLabel('Expiry (WIB)').fill('2099-12-01T12:00');
  await page.getByLabel('Entry').fill('1.1000');
  await page.getByLabel('Stop Loss').fill('1.0900');
  await page.getByLabel('TP 1').fill('1.1100');
  await page.getByLabel('Analysis').fill('Client preview signal');
  await page.getByRole('button', { name: /review signal/i }).click();
  await page.getByRole('button', { name: /confirm publish/i }).click();
  await expect(page.getByText('Signal published.')).toBeVisible();
  await expect(
    page.locator('.signal-card').filter({ hasText: 'Client preview signal' })
  ).toContainText('waiting for entry');

  await page.getByRole('button', { name: 'Market', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'MARKET', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Community', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'COMMUNITY', exact: true })).toBeVisible();
  const desktopViewport = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  const samplePost = page.locator('.member-card').first();
  await samplePost.locator('.forum-post-link').click();
  await expect(page.locator('.forum-reading-post img')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Comments', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.getByRole('button', { name: /^\d+ comments?$/ }).click();
  await expect(page.getByRole('heading', { name: 'Comments', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Back to forum' }).click();
  const reportPost = samplePost.getByRole('button', { name: 'Report post' });
  const reportDialog = page.getByRole('dialog', { name: 'Submit a report' });
  await reportPost.click();
  await expect(reportDialog.getByRole('button', { name: 'Send report' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(reportDialog).toBeHidden();
  await expect(reportPost).toBeFocused();
  await reportPost.click();
  await reportDialog.getByRole('radio', { name: 'Spam' }).check();
  await reportDialog.getByRole('button', { name: 'Send report' }).click();
  await expect(reportDialog).toBeHidden();
  await expect(samplePost.getByText('Report sent')).toBeVisible();
  await page.setViewportSize(desktopViewport);
  await samplePost.locator('.forum-post-link').click();
  const postUrl = page.url();
  const comment = page.locator('.thread-comment').filter({ hasText: 'Keep risk controlled' });
  await comment.getByRole('button', { name: 'Report comment' }).click();
  await reportDialog.getByRole('radio', { name: 'Other' }).check();
  await reportDialog.getByRole('button', { name: 'Send report' }).click();
  await expect(comment.getByText('Report sent')).toBeVisible();
  await page.getByRole('button', { name: 'Back to forum' }).click();
  await page.getByRole('button', { name: 'Moderation' }).click();
  const commentReport = page
    .locator('.forum-report-card')
    .filter({ hasText: 'Keep risk controlled' });
  await commentReport.getByRole('link', { name: 'View post' }).click();
  await expect(page).toHaveURL(postUrl);
  await expect(comment).toBeVisible();
  await page.getByRole('button', { name: 'Back to reports' }).click();
  await commentReport.getByRole('button', { name: 'Dismiss report' }).click();
  await commentReport.getByRole('button', { name: 'Confirm dismissal' }).click();
  const postReport = page.locator('.forum-report-card').filter({ hasText: 'Spam · Post' });
  await postReport.getByRole('link', { name: 'View post' }).click();
  await expect(page).toHaveURL(postUrl);
  await page.getByRole('button', { name: 'Back to reports' }).click();
  await postReport.getByRole('button', { name: 'Dismiss report' }).click();
  await postReport.getByRole('button', { name: 'Confirm dismissal' }).click();
  await expect(page.getByText('No pending reports on this page.')).toBeVisible();
  await page.getByRole('button', { name: 'Chat', exact: true }).click();
  await page.getByRole('button', { name: 'New chat' }).click();
  await page.getByLabel('Name or username').fill('demo-owner');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('button', { name: /Demo Owner.*demo-owner/i }).click();
  await page.getByPlaceholder('Write a message...').fill('Preview direct message');
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.locator('.bubble.sent', { hasText: 'Preview direct message' })).toBeVisible();
  expect(backendRequests).toEqual([]);
});

for (const [role, label] of [
  ['member', 'Member'],
  ['admin', 'Admin'],
  ['owner', 'Owner'],
]) {
  test(`preview role ${role} persists and shows appropriate signal controls`, async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: label, exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.reload();
    await expect(page).toHaveURL(/\/dashboard$/);
    const session = await page.evaluate(() => JSON.parse(localStorage.getItem('nh.session')));
    expect(session.user.role).toBe(role);
    await page.getByRole('button', { name: 'Signal', exact: true }).click();
    await page.getByRole('button', { name: 'TEAM EXPERT' }).click();
    const publish = page.getByRole('button', { name: /add signal/i });
    if (['admin', 'owner'].includes(role)) await expect(publish).toBeVisible();
    else await expect(publish).toHaveCount(0);
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: 'Logout', exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.getByRole('button', { name: 'Member', exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.locator('.client-preview-banner')).toContainText('Role: member');
  });
}
