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

/** Everything the page keeps in the browser, as one string. */
function storedText(page: Page): Promise<string> {
  return page.evaluate<string>(
    'JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie])',
  );
}

/** The jwt.io example, HS256 with the secret « your-256-bit-secret ». */
const TOKEN =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';

test.use({ locale: 'en-US' });

test('reads a token, checks it with Web Crypto, and keeps it nowhere', async ({
  page,
  baseURL,
}) => {
  const unexpected = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  await page.goto('/developer/jwt');
  await expect(page.getByRole('heading', { name: 'JWT', exact: true })).toBeVisible();

  await page.getByRole('textbox', { name: 'Token' }).fill(TOKEN);
  await expect(page.getByRole('region', { name: 'Payload' }).locator('pre')).toContainText(
    '"name": "John Doe"',
  );
  await expect(page.getByText('Valid, with no expiry date')).toBeVisible();

  const secret = page.getByRole('textbox', { name: 'Secret' });
  await secret.fill('your-256-bit-secret');
  await expect(page.getByText(/^Signature verified/)).toBeVisible();
  await secret.fill('nope');
  await expect(page.getByText(/^Invalid signature/)).toBeVisible();

  // Neither the token nor the key goes into the address, the title or the storage.
  expect(page.url()).not.toContain('eyJ');
  expect(await page.title()).not.toContain('eyJ');
  const stored = await storedText(page);
  expect(stored).not.toContain('eyJ');
  expect(stored).not.toContain('nope');
  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('the example shows a valid token, signed with its secret', async ({ page }) => {
  await page.goto('/developer/jwt');
  await page.getByRole('button', { name: 'Example' }).click();
  await expect(page.getByText(/^Valid, expires in/)).toBeVisible();
  await expect(page.getByText(/^Signature verified/)).toBeVisible();
});

test('fits a phone of 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/developer/jwt');
  await page.getByRole('button', { name: 'Example' }).click();
  await expect(page.getByText(/^Signature verified/)).toBeVisible();
  const width = await page.evaluate<number>('document.documentElement.scrollWidth');
  expect(width).toBeLessThanOrEqual(320);
});
