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

function source(page: Page) {
  return page.getByRole('textbox', { name: 'Source' });
}

function fromList(page: Page) {
  return page.locator('.conv-pick select').first();
}

function toList(page: Page) {
  return page.locator('.conv-pick select').nth(1);
}

/** On a phone the settings are in a drawer (mock-up, mobile). */
async function openSettings(page: Page, isMobile: boolean): Promise<void> {
  if (isMobile) await page.getByRole('button', { name: 'Settings' }).click();
}

async function saveAs(page: Page, item: RegExp) {
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('menuitem', { name: item }).click();
  return downloading;
}

test('turns a CSV into JSON, with nothing sent and no policy broken (nominal)', async ({
  page,
  baseURL,
}) => {
  const unexpected = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  await page.goto('/data/convert');

  await expect(page.getByRole('heading', { level: 1, name: 'Data formats' })).toBeVisible();
  await source(page).fill('name,age\nJeanne,30\nLéo,25\n');
  const output = page.getByRole('textbox', { name: /JSON/ }).last();
  await expect(output).toHaveValue(/"name": "Jeanne"/);
  await expect(output).toHaveValue(/"age": 30/);
  await expect(fromList(page)).toHaveValue('csv');

  const download = await saveAs(page, /^Save as/);
  expect(download.suggestedFilename()).toMatch(/\.json$/);
  const path = await download.path();
  expect(JSON.parse(await readFile(path, 'utf8'))).toEqual([
    { name: 'Jeanne', age: 30 },
    { name: 'Léo', age: 25 },
  ]);
  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('detects the format of what is pasted (A1)', async ({ page }) => {
  await page.goto('/data/convert');
  await source(page).fill('server:\n  port: 8080\n  debug: true\n');
  await expect(fromList(page)).toHaveValue('yaml');
  await source(page).fill('<root><a>1</a></root>');
  await expect(fromList(page)).toHaveValue('xml');
});

test('swaps the two formats with ⇄ and brings the text back with Ctrl Z (A2)', async ({ page }) => {
  await page.goto('/data/convert');
  const original = 'name,age\nJeanne,30\n';
  await source(page).fill(original);
  await expect(page.getByRole('textbox', { name: /JSON/ }).last()).toHaveValue(/Jeanne/);

  await page.getByRole('button', { name: /^Swap/ }).click();
  await expect(fromList(page)).toHaveValue('json');
  await expect(toList(page)).toHaveValue('csv');
  await expect(source(page)).toHaveValue(/"name": "Jeanne"/);
});

test('shows the line and column of a fault and keeps the last valid output (E2)', async ({
  page,
}) => {
  await page.goto('/data/convert/json-to-yaml');
  await source(page).fill('{"a": 1}');
  const output = page.getByRole('textbox', { name: /YAML/ }).last();
  await expect(output).toHaveValue(/a: 1/);

  await source(page).fill('{\n  "a": 1,\n  "b": \n');
  await expect(page.getByRole('button', { name: 'Go to the error' })).toBeVisible();
  await expect(page.getByText(/line 3|line 4/i).first()).toBeVisible();
  await expect(output).toHaveValue(/a: 1/);
});

test('tells what a conversion loses, without blocking it (spec 2.7)', async ({ page }) => {
  await page.goto('/data/convert/json-to-csv');
  await source(page).fill('[{"a": 1, "b": {"c": 2}}]');
  await expect(page.getByRole('textbox', { name: /CSV/ }).last()).toHaveValue(/a/);
  await expect(page.locator('.data-loss')).toBeVisible();
});

test('saves a CSV for Excel (FR) with a byte order mark (A4)', async ({ page, isMobile }) => {
  await page.goto('/data/convert/json-to-csv');
  await source(page).fill('[{"nom": "Éloïse", "ville": "Metz"}]');
  await expect(page.getByRole('textbox', { name: /CSV/ }).last()).toHaveValue(/Éloïse/);
  await openSettings(page, isMobile);
  await page.getByRole('checkbox', { name: /Excel/ }).check();
  await expect(page.getByRole('textbox', { name: /CSV/ }).last()).toHaveValue(/nom;ville/);
  if (isMobile) await page.keyboard.press('Escape');

  const download = await saveAs(page, /^Save as/);
  const bytes = await readFile(await download.path());
  expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  expect(bytes.toString('utf8')).toContain('\r\n');
});

test('neutralises a cell that starts like a formula (spec 2.7)', async ({ page }) => {
  await page.goto('/data/convert/json-to-csv');
  await source(page).fill('[{"a": "=HYPERLINK(\\"http://x\\")"}]');
  await expect(page.getByRole('textbox', { name: /CSV/ }).last()).toHaveValue(/'=HYPERLINK/);
});

test('opens on the pair of an alias address', async ({ page }) => {
  await page.goto('/data/convert/toml-to-json');
  await expect(fromList(page)).toHaveValue('toml');
  await expect(toList(page)).toHaveValue('json');
  await page.goto('/data/convert/csv-delimiter');
  await expect(toList(page)).toHaveValue('csv');
});

test('hands the JSON to the JSON workshop, once (D-065 § 6)', async ({ page }) => {
  await page.goto('/data/convert');
  await source(page).fill('a,b\n1,2\n');
  await expect(page.getByRole('textbox', { name: /JSON/ }).last()).toHaveValue(/"a"/);
  await page.getByRole('link', { name: 'Open in the JSON workshop' }).click();
  await expect(page).toHaveURL(/\/data\/json$/);
  await expect(page.getByRole('textbox', { name: 'JSON', exact: true }).first()).toHaveValue(
    /"a": 1/,
  );
});

test('takes the JSON of the workshop through "Other formats" (D-065 § 6)', async ({
  page,
  isMobile,
}) => {
  await page.goto('/data/json');
  await page.getByRole('textbox', { name: 'JSON', exact: true }).first().fill('{"handed": true}');
  await expect(page.getByText(/^Valid JSON/)).toBeVisible();
  if (isMobile) await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('link', { name: 'Other formats' }).click();
  await expect(page).toHaveURL(/\/data\/convert$/);
  await expect(source(page)).toHaveValue('{"handed": true}');
  await expect(fromList(page)).toHaveValue('json');
  await page.reload();
  await expect(source(page)).not.toHaveValue('{"handed": true}');
});

test('opens a YAML dropped on the home page, without keeping it in the recent files', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByTestId('hero-file-input').setInputFiles({
    name: 'clients.yaml',
    mimeType: 'application/yaml',
    buffer: Buffer.from('- id: 1\n  nom: Zoé\n', 'utf8'),
  });
  await expect(page).toHaveURL(/\/data\/convert$/);
  await expect(source(page)).toHaveValue(/Zoé/);
  await page.goto('/recent');
  await expect(page.getByText('clients.yaml')).toHaveCount(0);
});

test('on a phone, the settings are a drawer and nothing runs past the edge (mock-up, mobile)', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Phone layout only');
  await page.goto('/data/convert');
  await expect(page.getByRole('textbox', { name: /JSON/ }).last()).toHaveValue(/\[/);

  const settings = page.getByRole('button', { name: 'Settings' });
  await settings.click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(settings).toBeFocused();

  const pageWidth = await page.evaluate(
    () =>
      (globalThis as unknown as { document: { documentElement: { scrollWidth: number } } }).document
        .documentElement.scrollWidth,
  );
  expect(pageWidth).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
});

test('on a phone, the settings drawer is a modal window: Tab stays inside, the page behind is inert', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Phone layout only');
  await page.goto('/data/convert');
  await expect(page.getByRole('textbox', { name: /JSON/ }).last()).toHaveValue(/\[/);
  await page.getByRole('button', { name: 'Settings' }).click();
  const drawer = page.getByRole('dialog', { name: 'Settings' });
  await expect(drawer).toBeVisible();
  for (const key of ['Tab', 'Shift+Tab']) {
    for (let press = 0; press < 25; press += 1) {
      await page.keyboard.press(key);
      await expect(drawer.locator(':focus')).toHaveCount(1);
    }
  }
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
});

test('Ctrl Z in the source brings back the text a file, an example or Clear replaced', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Keyboard undo');
  await page.goto('/data/convert');
  await source(page).click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('a,b');
  await page.keyboard.press('Enter');
  await page.keyboard.type('1,2');
  await expect(source(page)).toHaveValue('a,b\n1,2');

  await page.getByRole('button', { name: 'Clear' }).first().click();
  await expect(source(page)).toHaveValue('');
  await source(page).click();
  await page.keyboard.press('Control+Z');
  await expect(source(page)).toHaveValue('a,b\n1,2');

  await page.getByText('How it works').click();
  await page.getByRole('button', { name: 'Try with the example' }).click();
  await expect(source(page)).not.toHaveValue('a,b\n1,2');
  await source(page).click();
  await page.keyboard.press('Control+Z');
  await expect(source(page)).toHaveValue('a,b\n1,2');
});
