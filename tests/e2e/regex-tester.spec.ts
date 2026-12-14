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

test.use({ locale: 'en-US' });

test('tests a pattern on a text, and keeps it nowhere', async ({ page, baseURL }) => {
  const unexpected = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  await page.goto('/developer/regex');
  await expect(page.getByRole('heading', { name: 'Regex tester', exact: true })).toBeVisible();
  // The example runs at once, in the worker.
  await expect(page.getByText('3 matches')).toBeVisible();

  await page.getByRole('textbox', { name: 'Regular expression' }).fill('(?<user>\\w+)@(\\w+)');
  await page.getByRole('textbox', { name: 'Test text' }).fill('ada@lovelace, bob@secret-mail');
  await expect(page.getByText('2 matches')).toBeVisible();
  await expect(page.locator('.regex-backdrop mark')).toHaveText(['ada@lovelace', 'bob@secret']);
  await expect(page.getByRole('table')).toContainText('Group 1 (user)');

  await page.getByRole('tab', { name: 'Replace' }).click();
  await page.getByRole('textbox', { name: 'Replace with' }).fill('$<user> at $2');
  await expect(page.getByLabel('Text replaced', { exact: true })).toHaveText(
    'ada at lovelace, bob at secret-mail',
  );

  expect(page.url()).not.toContain('ada');
  const stored = await page.evaluate<string>(
    'JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie])',
  );
  expect(stored).not.toContain('lovelace');
  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('stops a pattern that never ends, and keeps the page alive', async ({ page }) => {
  await page.goto('/developer/regex');
  await expect(page.getByText('3 matches')).toBeVisible();
  await page.getByRole('textbox', { name: 'Test text' }).fill(`${'a'.repeat(40)}!`);
  await page.getByRole('textbox', { name: 'Regular expression' }).fill('(a+)+$');
  await expect(page.getByText(/Stopped after 2 s/)).toBeVisible({ timeout: 10_000 });
  // The page never froze: a sane pattern runs at once, in a fresh worker.
  await page.getByRole('textbox', { name: 'Regular expression' }).fill('a{3}');
  await expect(page.getByText('13 matches')).toBeVisible();
  await expect(page.getByText(/Stopped after/)).toBeHidden();
});

test('says what is wrong with a pattern', async ({ page }) => {
  await page.goto('/developer/regex');
  await page.getByRole('textbox', { name: 'Regular expression' }).fill('[a-');
  await expect(page.getByRole('alert')).toContainText(
    'A class opens with [ but never closes with ].',
  );
});

test('loads a pattern of the library', async ({ page }) => {
  await page.goto('/developer/regex/library');
  await page.getByRole('button', { name: /^Email address/ }).click();
  await expect(page.getByText('2 matches')).toBeVisible();
  await expect(page).toHaveURL(/\/developer\/regex$/);
});

test('escapes a text into a pattern', async ({ page }) => {
  await page.goto('/developer/regex/escape');
  await page.getByRole('textbox', { name: 'Text to escape' }).fill('(1+1)?');
  await page.getByRole('button', { name: 'Use as the pattern' }).click();
  await expect(page.getByRole('textbox', { name: 'Regular expression' })).toHaveValue(
    '\\(1\\+1\\)\\?',
  );
});

test('fits a phone of 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/developer/regex/extract');
  await expect(page.getByText('3 matches')).toBeVisible();
  await expect(page.getByLabel('The list', { exact: true })).toContainText('2024-05-17');
  const width = await page.evaluate<number>('document.documentElement.scrollWidth');
  expect(width).toBeLessThanOrEqual(320);
});
