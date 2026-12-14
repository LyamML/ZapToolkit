import { expect, test, type Page } from '@playwright/test';

/** Fails the test if anything but a plain GET to the site itself leaves the page. */
function watchNetwork(page: Page, baseURL: string | undefined): string[] {
  const unexpected: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    const local =
      url.startsWith('blob:') ||
      url.startsWith('data:') ||
      (baseURL !== undefined && url.startsWith(baseURL));
    if (!local || request.method() !== 'GET') {
      unexpected.push(`${request.method()} ${url}`);
    }
  });
  return unexpected;
}

/** Collects the Content-Security-Policy violations reported by the browser. */
function watchPolicy(page: Page): string[] {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (/Content Security Policy|Content-Security-Policy/i.test(message.text())) {
      violations.push(message.text());
    }
  });
  return violations;
}

const SHA256_ABC = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

test.use({ locale: 'en-US' });

test('hashes a text, compares it, and keeps it nowhere', async ({ page, baseURL }) => {
  const unexpected = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  await page.goto('/developer/hashes');
  await expect(page.getByRole('heading', { name: 'Hashes', exact: true })).toBeVisible();

  await page.getByRole('textbox', { name: 'Text' }).fill('abc');
  await expect(page.getByText(SHA256_ABC)).toBeVisible();
  await page.getByRole('textbox', { name: 'Compare with' }).fill(`sha256:${SHA256_ABC}`);
  await expect(page.getByText(/^Same as the SHA-256/)).toBeVisible();

  await page.getByRole('textbox', { name: 'HMAC key' }).fill('s3cret');
  await expect(page.getByText('HMAC-SHA-256', { exact: true }).first()).toBeVisible();

  expect(page.url()).not.toContain('abc');
  const stored = await page.evaluate<string>(
    'JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie])',
  );
  expect(stored).not.toContain('s3cret');
  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('hashes a file chosen from the computer', async ({ page }) => {
  await page.goto('/developer/hashes/file');
  await page.getByLabel('Choose a file').setInputFiles({
    name: 'abc.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('abc'),
  });
  await expect(page.getByText(SHA256_ABC)).toBeVisible();
  await expect(page.getByText('abc.txt')).toBeVisible();
});

test('fits a phone of 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/developer/hashes');
  await page.getByRole('textbox', { name: 'Text' }).fill('abc');
  await expect(page.getByText(SHA256_ABC)).toBeVisible();
  const width = await page.evaluate<number>('document.documentElement.scrollWidth');
  expect(width).toBeLessThanOrEqual(320);
});
