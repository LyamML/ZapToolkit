import { expect, test } from '@playwright/test';

/** The Caddyfile's policy; only `upgrade-insecure-requests` is left out by the plain-HTTP preview. */
const PREVIEW_POLICY =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; " +
  "img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; " +
  "object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

test('the preview serves the production Content-Security-Policy', async ({ page }) => {
  const response = await page.goto('/');
  const headers = response?.headers() ?? {};

  // Exactly this: WebAssembly may compile (D-050), no script may come from elsewhere or eval.
  expect(headers['content-security-policy']).toBe(PREVIEW_POLICY);
  expect(headers['permissions-policy']).toBe(
    'camera=(self), microphone=(), geolocation=(), payment=(), usb=()',
  );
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
