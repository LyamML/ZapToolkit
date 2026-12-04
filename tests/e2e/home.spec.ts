import { expect, test } from '@playwright/test';

test('home page loads with the Zap heading', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1, name: 'zap' })).toBeVisible();
});

test('home page sends no request to another origin', async ({ page, baseURL }) => {
  const foreignRequests: string[] = [];
  page.on('request', (request) => {
    if (baseURL !== undefined && !request.url().startsWith(baseURL)) {
      foreignRequests.push(request.url());
    }
  });

  await page.goto('/');
  await page.waitForLoadState('networkidle');

  expect(foreignRequests).toEqual([]);
});
