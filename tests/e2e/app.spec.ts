import { expect, test } from '@playwright/test';

test.describe('jm-web E2E', () => {
  test('shows validation error for invalid comic ID', async ({ page }) => {
    await page.goto('/');
    await page.fill('#comic-id-input', 'invalid-id');
    await page.click('#submit-btn');

    const errorBox = page.locator('#error-box');
    await expect(errorBox).toBeVisible();
    await expect(errorBox).toContainText('漫画 ID 格式无效');
  });

  test('downloads a valid PDF for authorized test comic ID', async ({ page }) => {
    await page.goto('/');
    await page.fill('#comic-id-input', '350234');

    const downloadPromise = page.waitForEvent('download');
    await page.click('#submit-btn');

    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain('350234.pdf');
  });

  test('allows cancelling an in-flight download', async ({ page }) => {
    await page.goto('/');
    await page.fill('#comic-id-input', '100001');
    await page.click('#submit-btn');

    const cancelBtn = page.locator('#cancel-btn');
    await expect(cancelBtn).toBeVisible();
    await cancelBtn.click();

    await expect(page.locator('#progress-title')).toContainText('下载已取消');
    await expect(page.locator('#submit-btn')).toBeVisible();
  });

  test('displays error for missing/404 comic ID', async ({ page }) => {
    await page.goto('/');
    await page.fill('#comic-id-input', '404');
    await page.click('#submit-btn');

    const errorBox = page.locator('#error-box');
    await expect(errorBox).toBeVisible();
    await expect(errorBox).toContainText('404');
  });
});
