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

/** Two versions of a text of `count` lines, a line changed every 50. */
function versions(count: number): [string, string] {
  const lines = Array.from({ length: count }, (_, i) => `line ${String(i)} of the text`);
  const edited = lines.map((line, i) => (i % 50 === 7 ? `${line}, edited` : line));
  return [lines.join('\n'), edited.join('\n')];
}

test.use({ locale: 'en-US' });

test('compares two texts in its worker, and keeps them nowhere', async ({ page, baseURL }) => {
  const unexpected = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  await page.goto('/developer/diff');
  await expect(page.getByRole('heading', { name: 'Diff checker', exact: true })).toBeVisible();

  await page
    .getByRole('textbox', { name: 'Original' })
    .fill('the quick brown fox\nsecret-token-1\n');
  await page.getByRole('textbox', { name: 'Changed' }).fill('the quick red fox\nsecret-token-1\n');
  const results = page.getByRole('region', { name: 'Differences' });
  await expect(results.locator('del', { hasText: 'brown' })).toBeVisible();
  await expect(results.locator('ins', { hasText: 'red' })).toBeVisible();
  await expect(results.getByText('1 changed')).toBeVisible();

  expect(page.url()).not.toContain('fox');
  const stored = await page.evaluate<string>(
    'JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie])',
  );
  expect(stored).not.toContain('secret-token-1');
  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('stays responsive on two files of 10 000 lines', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/developer/diff');
  const [before, after] = versions(10_000);
  await page.getByLabel('Open a file · Original').setInputFiles({
    name: 'before.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(before),
  });
  const started = Date.now();
  await page.getByLabel('Open a file · Changed').setInputFiles({
    name: 'after.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(after),
  });
  // The page answers while the worker compares.
  await page.getByRole('checkbox', { name: 'Ignore case' }).check();
  await expect(page.getByRole('checkbox', { name: 'Ignore case' })).toBeChecked();
  const results = page.getByRole('region', { name: 'Differences' });
  await expect(results.getByText('200 changed')).toBeVisible({ timeout: 20_000 });
  expect(Date.now() - started).toBeLessThan(20_000);
  // A page of rows at a time, the rest a click away.
  await expect(results.getByRole('button', { name: /^Show [\d,]+ more rows$/ })).toBeVisible();
});

test('copies a unified patch', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Clipboard permissions are a Chromium feature.');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/developer/diff');
  await page.getByRole('textbox', { name: 'Original' }).fill('a\nb\n');
  await page.getByRole('textbox', { name: 'Changed' }).fill('a\nc\n');
  await page.getByRole('button', { name: 'Copy as patch' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  const patch = await page.evaluate<string>('navigator.clipboard.readText()');
  // The system clipboard of Windows ends its lines with CRLF.
  expect(patch.replace(/\r\n/g, '\n')).toBe(
    '--- a/original\n+++ b/changed\n@@ -1,2 +1,2 @@\n a\n-b\n+c\n',
  );
});

test('lists the values that differ between two JSON documents', async ({ page }) => {
  await page.goto('/developer/diff/json');
  await page.getByRole('textbox', { name: 'Original' }).fill('{"a": 1, "b": [1, 2]}');
  await page.getByRole('textbox', { name: 'Changed' }).fill('{"b": [1, 2, 3], "a": 2}');
  const results = page.getByRole('region', { name: 'Differences' });
  await expect(results.getByText('$.a', { exact: true })).toBeVisible();
  await expect(results.getByText('$.b[2]', { exact: true })).toBeVisible();

  await page.getByRole('textbox', { name: 'Changed' }).fill('{"a": 2,}');
  await expect(page.getByRole('alert')).toContainText(/Line 1, column \d+ · Extra comma/);
});

test('opens a text file on each side', async ({ page }) => {
  await page.goto('/developer/diff');
  await page.getByLabel('Open a file · Original').setInputFiles({
    name: 'v1.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('one\ntwo\n'),
  });
  await page.getByLabel('Open a file · Changed').setInputFiles({
    name: 'v2.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('one\nthree\n'),
  });
  await expect(page.getByText('v1.txt')).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Differences' }).getByText('1 changed'),
  ).toBeVisible();
});

test('fits a phone of 320 px, in one column', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/developer/diff');
  await page.getByRole('button', { name: 'Try with an example' }).click();
  const results = page.getByRole('region', { name: 'Differences' });
  await expect(results.locator('table.is-unified')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Side by side' })).toHaveCount(0);
  const width = await page.evaluate<number>('document.documentElement.scrollWidth');
  expect(width).toBeLessThanOrEqual(320);
});
