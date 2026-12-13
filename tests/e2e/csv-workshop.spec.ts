import { readFile } from 'node:fs/promises';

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

/** What the page keeps in the browser, other than the language, theme and recent tools. */
async function storedKeys(page: Page): Promise<string[]> {
  return page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]);
}

async function openExample(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Try with an example' }).click();
  await expect(page.getByRole('grid', { name: 'Table' })).toBeVisible();
}

async function saveAs(page: Page, item: RegExp) {
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Save/ }).first().click();
  await page.getByRole('menuitem', { name: item }).click();
  return downloading;
}

const TABLE = 'name;city;amount\nJeanne;Lyon;12,50\nLéo;Nantes;8\nZoé;Lyon;=1+2\n';

test('opens the example, sorts, filters and saves it as received (nominal)', async ({
  page,
  baseURL,
  isMobile,
}) => {
  const unexpected = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  await page.goto('/data/csv');
  const before = await storedKeys(page);

  await expect(page.getByRole('heading', { level: 1, name: 'CSV workshop' })).toBeVisible();
  await openExample(page);
  await expect(page.getByText('commandes-exemple.csv', { exact: true })).toBeVisible();
  await expect(
    page.getByText(isMobile ? '32 × 7' : '32 rows × 7 columns', { exact: true }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Sort by montant' }).click();
  await expect(page.getByRole('columnheader', { name: /montant/ })).toHaveAttribute(
    'aria-sort',
    'ascending',
  );

  await page.getByRole('button', { name: '2 duplicates' }).click();
  await expect(page.getByRole('button', { name: /^Remove the filter/ })).toBeVisible();
  await page.getByRole('button', { name: /^Remove the filter/ }).click();

  const download = await saveAs(page, /^Save as CSV/);
  expect(download.suggestedFilename()).toBe('commandes-exemple.csv');
  const saved = await readFile(await download.path());
  expect(saved.toString('utf8')).toMatch(/^n°;date;client;ville;montant;statut;e-mail\r\n1001;/);

  expect(page.url()).toMatch(/\/data\/csv$/);
  expect(await storedKeys(page)).toEqual(before);
  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('gives back the very bytes of a file, and guards formulas for Excel', async ({ page }) => {
  await page.goto('/data/csv');
  await page.getByTestId('csv-file-input').setInputFiles({
    name: 'notes.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(TABLE, 'utf8'),
  });
  await expect(page.getByRole('grid', { name: 'Table' })).toBeVisible();
  await expect(page.getByText('=1+2')).toBeVisible();

  // « Protect formulas » is on by default: the cell that starts with = is neutralised.
  const guarded = await saveAs(page, /^Save as CSV/);
  expect((await readFile(await guarded.path())).toString('utf8')).toContain("Zoé;Lyon;'=1+2\n");

  await page.getByRole('button', { name: /^Save/ }).first().click();
  await page.getByRole('menuitemcheckbox', { name: /^Protect formulas/ }).click();
  await page.keyboard.press('Escape');
  const same = await saveAs(page, /^Save as CSV/);
  expect((await readFile(await same.path())).toString('utf8')).toBe(TABLE);

  const excel = await saveAs(page, /^For Excel/);
  const bytes = await readFile(await excel.path());
  expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  expect(bytes.subarray(3).toString('utf8')).toContain('Zoé;Lyon;=1+2\r\n');
});

test('refuses a file that is not a text, and keeps the drop zone (E4)', async ({ page }) => {
  await page.goto('/data/csv');
  await page.getByTestId('csv-file-input').setInputFiles({
    name: 'photo.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0x0d, 0, 1, 0, 2]),
  });
  await expect(page.getByRole('alert')).toContainText('photo.csv');
  await expect(page.getByRole('button', { name: 'Try with an example' })).toBeVisible();
});

test('moves in the grid with the keyboard only', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Keyboard');
  await page.goto('/data/csv');
  await openExample(page);
  await page.getByRole('searchbox', { name: 'Search the table' }).focus();
  await page.keyboard.press('Tab');
  await expect(page.locator('[role="gridcell"]:focus')).toHaveText('1001');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('[role="gridcell"]:focus')).toHaveText('2026-03-03');
  await page.keyboard.press('Control+End');
  await expect(page.locator('[role="gridcell"]:focus')).toContainText('example.com');
  await page.keyboard.press('Control+Home');
  await expect(page.locator('[role="gridcell"]:focus')).toHaveText('1001');
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('[role="columnheader"]:focus')).toContainText('n°');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Column “n°”' })).toBeVisible();
});

test('a table dropped on the home page opens here, and stays out of the recent files', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByTestId('hero-file-input').setInputFiles({
    name: 'clients.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('id;nom\n1;Zoé\n', 'utf8'),
  });
  await expect(page).toHaveURL(/\/data\/csv$/);
  await expect(page.getByText('Zoé')).toBeVisible();
  await page.goto('/recent');
  await expect(page.getByText('clients.csv')).toHaveCount(0);
});

test('an alias opens its own tab with its note (A1)', async ({ page }) => {
  await page.goto('/data/csv/validate');
  await openExample(page).catch(() => undefined);
  await expect(page.getByRole('tab', { name: /Check/, selected: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Go to line 30' })).toBeVisible();
});

test('on a phone, Save sits on the bottom bar and the panel is a drawer (mock-up, mobile)', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Phone layout only');
  await page.goto('/data/csv');
  await openExample(page);
  const width = await page.evaluate(
    () =>
      (globalThis as unknown as { document: { documentElement: { scrollWidth: number } } }).document
        .documentElement.scrollWidth,
  );
  expect(width).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
  await expect(page.locator('.json-bottom').getByRole('button', { name: /^Save/ })).toBeVisible();
  await page.getByRole('button', { name: 'date', exact: true }).click();
  const drawer = page.getByRole('dialog', { name: 'Actions' });
  await expect(drawer.getByRole('region', { name: 'Column “date”' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
});

test('on a phone, the status line and the Check tab with its count stay in sight', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Phone layout only');
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/data/csv');
    await expect(page.getByText('or paste a file or a table with')).toBeHidden();
    await openExample(page);
    await expect(page.getByText('32 rows of 32 shown')).toBeInViewport();
    const check = page.getByRole('tab', { name: 'Check, 2 problems' });
    await expect(check).toBeInViewport({ ratio: 1 });
    await expect(check.locator('.csv-badge')).toBeInViewport({ ratio: 1 });
  }
});

test('the type under a header is read whole', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop layout');
  await page.goto('/data/csv');
  await openExample(page);
  const type = page.getByText('Number · 1 out of type');
  await expect(type).toBeVisible();
  const cut = await type.evaluate((element) => {
    const box = element as unknown as { scrollWidth: number; clientWidth: number };
    return box.scrollWidth > box.clientWidth;
  });
  expect(cut).toBe(false);
});
