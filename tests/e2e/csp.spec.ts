import { expect, test } from '@playwright/test';

test('the preview serves the production Content-Security-Policy', async ({ page }) => {
  const response = await page.goto('/');

  expect(response?.headers()['content-security-policy']).toContain("connect-src 'self'");
});

test('the PDF tool runs under that policy without any violation', async ({ page }) => {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (/Content Security Policy|Content-Security-Policy/i.test(message.text())) {
      violations.push(message.text());
    }
  });
  await page.goto('/pdf/organize');

  await page.getByRole('button', { name: 'Try with an example' }).first().click();
  await page.getByRole('option', { name: /^Page 1:/ }).scrollIntoViewIfNeeded();

  await expect(page.locator('.thumbnail.is-drawn').first()).toBeVisible();
  expect(violations).toEqual([]);
});
