import { readFile, writeFile } from 'node:fs/promises';

import { expect, test, type Page } from '@playwright/test';

/** Every request that leaves the site, or that is not a plain GET. */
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

function watchPolicy(page: Page): string[] {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (/Content Security Policy|Content-Security-Policy/i.test(message.text())) {
      violations.push(message.text());
    }
  });
  page.on('pageerror', (error) => {
    violations.push(error.message);
  });
  return violations;
}

function editor(page: Page) {
  return page.getByRole('textbox', { name: 'JSON', exact: true }).first();
}

/** On a phone the view is chosen in a list (mock-up, mobile); on a computer, in tabs. */
async function openView(page: Page, isMobile: boolean, view: string, name: string): Promise<void> {
  if (isMobile) {
    await page.getByRole('combobox', { name: 'View' }).selectOption(view);
  } else {
    await page.getByRole('tab', { name }).click();
  }
}

test('formats a JSON and saves it, with nothing sent and no policy broken (nominal)', async ({
  page,
  baseURL,
}) => {
  const unexpected = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  await page.goto('/data/json');

  await expect(page.getByRole('heading', { level: 1, name: 'JSON workshop' })).toBeVisible();
  await expect(page.getByText(/^Valid JSON · \d+ bytes$/)).toBeVisible();
  await editor(page).fill('{"b":1,"a":{"c":true}}');
  await expect(page.getByText('Valid JSON · 22 bytes')).toBeVisible();

  const settings = page.getByRole('button', { name: 'Settings' });
  if (await settings.isVisible()) await settings.click();
  await page.getByRole('button', { name: 'Format', exact: true }).click();
  await expect(editor(page)).toHaveValue('{\n  "b": 1,\n  "a": {\n    "c": true\n  }\n}');
  if (await settings.isVisible()) await page.getByRole('button', { name: 'Close' }).click();

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('data.json');
  const path = await download.path();
  expect(JSON.parse(await readFile(path, 'utf8'))).toEqual({ b: 1, a: { c: true } });

  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('says where an invalid JSON breaks, then repairs it (E1, E2)', async ({ page }) => {
  await page.goto('/data/json');
  await editor(page).fill("{\n  'name': 'Zap',\n}");

  const banner = page.getByRole('alert');
  await expect(banner).toContainText('Line 2, column 3');
  await expect(banner).toContainText('Texts are written between double quotes');
  await expect(page.getByText('Invalid JSON', { exact: true })).toBeVisible();

  await banner.getByRole('button', { name: 'Go to the error' }).click();
  await expect(editor(page)).toBeFocused();

  await banner.getByRole('button', { name: 'Repair' }).click();
  await expect(editor(page)).toHaveValue('{\n  "name": "Zap"\n}');
  await expect(page.getByText('Repaired:')).toBeVisible();
  await expect(page.getByText(/^Valid JSON/)).toBeVisible();
});

test('runs a JSONPath query on the example (2.3)', async ({ page }) => {
  await page.goto('/data/json/path');

  await page.getByRole('textbox', { name: 'JSONPath query' }).fill('$.tools[?@.ready == true].id');

  await expect(page.getByText('2 results')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Result of the query' })).toHaveValue(
    '[\n  "pdf-organize",\n  "qr-code"\n]',
  );

  await page.getByRole('textbox', { name: 'JSONPath query' }).fill('$.tools[');
  await expect(page.getByText(/^Column \d+: this JSONPath query is not valid\.$/)).toBeVisible();
});

test('checks the example against its schema and lists the errors (2.5)', async ({
  page,
  isMobile,
}) => {
  await page.goto('/data/json/schema-validate');

  await expect(page.getByText('Does not follow the schema')).toBeVisible();
  if (isMobile) await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: '2 errors' })).toBeVisible();
  await expect(page.getByText('$.tools[2].note')).toBeVisible();
});

test('gives the TypeScript types of a JSON (2.4)', async ({ page, isMobile }) => {
  await page.goto('/data/json');
  await editor(page).fill('{"id": 7, "tags": ["a"], "owner": {"name": "Zap"}}');
  await expect(page.getByText(/^Valid JSON/)).toBeVisible();

  await openView(page, isMobile, 'typescript', 'TypeScript');

  await expect(page.getByRole('textbox', { name: 'Generated TypeScript' })).toHaveValue(
    /export interface Root \{\n {2}id: number;\n {2}tags: string\[\];\n {2}owner: Owner;\n\}/,
  );
  await expect(page.getByText('2 types')).toBeVisible();
});

test('shows a chosen array as a table, then its text selected (A12, A13)', async ({
  page,
  isMobile,
}) => {
  const payments = '[{"date": "2026-01-02", "amount": 600}]';
  await page.goto('/data/json');
  await editor(page).fill(`{"lines": [{"a": 1}], "payments": ${payments}}`);
  await expect(page.getByText(/^Valid JSON/)).toBeVisible();

  await openView(page, isMobile, 'tree', 'Tree');
  await page.getByRole('tree', { name: 'Tree of the JSON' }).getByText('"payments"').click();
  if (isMobile) await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'View as a table' }).click();

  await expect(page.getByRole('table', { name: 'Table of $.payments' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Back to the first table' })).toBeVisible();
  if (isMobile) await page.getByRole('button', { name: 'Settings' }).click();
  const panel = page.getByRole('region', { name: 'Displayed table' });
  await expect(panel.getByText('$.payments')).toBeVisible();
  await panel.getByRole('button', { name: 'View in the text' }).click();

  await expect(editor(page)).toBeFocused();
  const selected = await editor(page).evaluate((element) => {
    const area = element as unknown as {
      value: string;
      selectionStart: number;
      selectionEnd: number;
    };
    return area.value.slice(area.selectionStart, area.selectionEnd);
  });
  expect(selected).toBe(payments);
});

test('a JSON dropped on the home page opens in the workshop, never in the recent files', async ({
  page,
}, testInfo) => {
  const path = testInfo.outputPath('orders.json');
  await writeFile(path, '{"order": 42}');
  await page.goto('/');

  await page.getByTestId('hero-file-input').setInputFiles(path);

  await expect(page).toHaveURL(/\/data\/json$/);
  await expect(editor(page)).toHaveValue('{"order": 42}');

  await page.goBack();
  await expect(page.getByRole('region', { name: 'Recent files' })).not.toContainText('orders.json');
});

test('on a phone, the view is a list and the settings a drawer (mock-up, mobile)', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Phone layout only');
  await page.goto('/data/json');

  await expect(page.getByRole('tab')).toHaveCount(0);
  const views = page.getByRole('combobox', { name: 'View' });
  await expect(views).toHaveValue('text');

  const settings = page.getByRole('button', { name: 'Settings' });
  await settings.click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(settings).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeHidden();

  // Nothing runs past the right edge of the phone.
  const pageWidth = await page.evaluate(
    () =>
      (globalThis as unknown as { document: { documentElement: { scrollWidth: number } } }).document
        .documentElement.scrollWidth,
  );
  expect(pageWidth).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);

  await views.selectOption('tree');
  await expect(page.getByRole('tree', { name: 'Tree of the JSON' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
});
