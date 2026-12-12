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

/** "To": its label holds the list, so it is found by its place. */
function toList(page: Page) {
  return page.locator('.conv-pick select').nth(1);
}

/** On a phone the options are in a drawer (mock-up, mobile). */
async function openOptions(page: Page, isMobile: boolean): Promise<void> {
  if (isMobile) await page.getByRole('button', { name: 'Options' }).click();
}

test('writes the Java classes of a JSON, with nothing sent and no policy broken (nominal)', async ({
  page,
  baseURL,
}) => {
  const unexpected = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  await page.goto('/developer/convert');

  await expect(page.getByRole('heading', { level: 1, name: 'Type converter' })).toBeVisible();
  await expect(page.getByText(/^Valid JSON · \d+ classes$/)).toBeVisible();
  await source(page).fill('{"id": 7, "name": "Zap", "owner": {"login": "lyamml"}}');

  await expect(page.getByText('Valid JSON · 2 classes')).toBeVisible();
  const output = page.getByRole('textbox', { name: 'Generated Java' });
  await expect(output).toHaveValue(/public class Root \{/);
  await expect(output).toHaveValue(/public static class Owner \{/);
  await expect(output).toHaveValue(/private String name;/);

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('Root.java');
  const path = await download.path();
  expect(await readFile(path, 'utf8')).toContain('public class Root');

  await expect(page).toHaveURL(/\/developer\/convert$/);
  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('writes the types of another language at once, the address unchanged (A1)', async ({
  page,
}) => {
  await page.goto('/developer/convert/json-to-go');
  await source(page).fill('{"id": 7, "tags": ["a"]}');

  await expect(page.getByRole('textbox', { name: 'Generated Go' })).toHaveValue(
    /type Root struct \{\n\tId +int +`json:"id"`/,
  );
  await page.getByRole('combobox', { name: 'To' }).selectOption('python');
  await expect(page.getByRole('textbox', { name: 'Generated Python' })).toHaveValue(
    /class Root\(BaseModel\):/,
  );
  await expect(page).toHaveURL(/\/developer\/convert\/json-to-go$/);
});

test('puts the Java classes in separate files and saves a ZIP (A3)', async ({ page, isMobile }) => {
  await page.goto('/developer/convert');
  await source(page).fill('{"id": 7, "owner": {"login": "lyamml"}}');
  await expect(page.getByText('Valid JSON · 2 classes')).toBeVisible();

  await openOptions(page, isMobile);
  await page.getByText('Separate files', { exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Separate files' })).toBeChecked();
  if (isMobile) await page.keyboard.press('Escape');

  await expect(page.getByRole('tab')).toHaveText(['Root.java', 'Owner.java']);
  await expect(page.getByText('2 files in the ZIP')).toBeVisible();
  await page.getByRole('tab', { name: 'Owner.java' }).click();
  await expect(page.getByRole('textbox', { name: 'Owner.java' })).toHaveValue(
    /public class Owner \{/,
  );

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save as ZIP' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('classes.zip');
  const bytes = await readFile(await download.path());
  // A ZIP starts with "PK".
  expect(bytes.subarray(0, 2).toString('latin1')).toBe('PK');
});

test('keeps the last valid version while the JSON is broken (E1)', async ({ page }) => {
  await page.goto('/developer/convert');
  await source(page).fill('{"id": 7}');
  await expect(page.getByText('Valid JSON · 1 class')).toBeVisible();

  await source(page).fill('{"id": 7,');
  const banner = page.getByRole('alert');
  await expect(banner).toContainText('Line 1');
  await expect(page.getByText('Invalid JSON')).toBeVisible();
  await expect(page.getByText('Last valid version')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Generated Java' })).toHaveValue(
    /private long id;|private int id;/,
  );
  // Greyed with the muted ink, not faded: the text keeps its contrast (review of lot 1).
  const output = page.locator('.conv-output');
  await expect(output).toHaveAttribute('aria-busy', 'true');
  // The muted ink of the site, the colour of the "From" and "To" labels.
  const muted = page.locator('.conv-pick-label').first();
  const grey = await muted.evaluate(
    (element) =>
      (
        globalThis as unknown as { getComputedStyle(node: unknown): { color: string } }
      ).getComputedStyle(element).color,
  );
  await expect(output.locator('.json-l, .json-k, .json-s').first()).toHaveCSS('color', grey);
  await expect(output.locator('.json-code')).toHaveCSS('opacity', '1');
});

test('hands the JSON of the workshop to the converter, once (D-055 § 1)', async ({
  page,
  isMobile,
}) => {
  await page.goto('/data/json');
  await page.getByRole('textbox', { name: 'JSON', exact: true }).first().fill('{"handed": true}');
  await expect(page.getByText(/^Valid JSON/)).toBeVisible();
  if (isMobile) {
    await page.getByRole('combobox', { name: 'View' }).selectOption('typescript');
    // The link is with the TypeScript settings, in the drawer on a phone.
    await page.getByRole('button', { name: 'Settings' }).click();
  } else {
    await page.getByRole('tab', { name: 'TypeScript' }).click();
  }

  await page.getByRole('link', { name: 'Other languages' }).click();
  await expect(page).toHaveURL(/\/developer\/convert$/);
  await expect(source(page)).toHaveValue('{"handed": true}');
  await expect(page.getByRole('textbox', { name: 'Generated Java' })).toHaveValue(
    /private boolean handed;/,
  );

  // Erased once read: a reload opens on the example.
  await page.reload();
  await expect(source(page)).not.toHaveValue('{"handed": true}');
});

test('on a phone, the options are a drawer and nothing runs past the edge (mock-up, mobile)', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Phone layout only');
  await page.goto('/developer/convert');
  await expect(page.getByText(/^Valid JSON/)).toBeVisible();

  const options = page.getByRole('button', { name: 'Options' });
  await options.click();
  await expect(page.getByRole('heading', { name: 'Options' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(options).toBeFocused();

  const pageWidth = await page.evaluate(
    () =>
      (globalThis as unknown as { document: { documentElement: { scrollWidth: number } } }).document
        .documentElement.scrollWidth,
  );
  expect(pageWidth).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible();

  // The buttons over the two panes are 44 px targets on a phone (review of lot 1).
  for (const target of [
    page.getByLabel('Open a file'),
    page.getByRole('button', { name: 'Copy', exact: true }),
  ]) {
    const box = await target.boundingBox();
    expect([box?.width, box?.height]).toEqual([44, 44]);
  }
});

test('writes an example JSON of Java records, read in the worker (lot 2)', async ({
  page,
  baseURL,
  isMobile,
}) => {
  const unexpected = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  await page.goto('/developer/convert/java-to-json');

  await expect(page.getByText('Java read · 2 records, 1 enum')).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'From: Java, detected' })).toHaveValue('java');
  const output = page.getByRole('textbox', { name: 'Generated Example JSON' });
  await expect(output).toHaveValue(/"customerEmail": "jeanne@example\.com"/);
  await expect(output).toHaveValue(/"status": "PENDING"/);

  await openOptions(page, isMobile);
  await page.getByRole('combobox', { name: 'Main type' }).selectOption('Line');
  await expect(output).toHaveValue(/^\{\n {2}"sku": "ABC-123"/);

  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('detects TypeScript, tells what it loses, and swaps the direction (A13)', async ({ page }) => {
  await page.goto('/developer/convert');
  await expect(page.getByText(/^Valid JSON/)).toBeVisible();

  await source(page).fill(
    'export interface User {\n  id: number;\n  team: Team;\n  greet(): string;\n}\n',
  );
  await expect(page.getByText('TypeScript read · 1 interface')).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'From: TypeScript, detected' })).toBeVisible();
  await expect(page.locator('.conv-loss')).toHaveText(
    'Not carried over: 1 method (greet). Unknown type: Team.',
  );

  await toList(page).selectOption('java');
  const java = page.getByRole('textbox', { name: 'Generated Java' });
  await expect(java).toHaveValue(/public class User/);
  await page.getByRole('button', { name: 'Swap', exact: true }).click();
  await expect(source(page)).toHaveValue(/public class User/);
  await expect(page.getByText('Java read · 1 class')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Generated TypeScript' })).toHaveValue(
    /export interface User \{/,
  );

  await toList(page).selectOption('kotlin');
  const swap = page.getByRole('button', { name: 'Swap', exact: true });
  await expect(swap).toHaveAttribute('aria-disabled', 'true');
  await expect(swap).toHaveAttribute('title', 'Zap does not read Kotlin yet.');
});

test('keeps the target while a brace of the JSON is missing (review of lot 2, U1)', async ({
  page,
}) => {
  await page.goto('/developer/convert');
  await expect(page.getByText(/^Valid JSON/)).toBeVisible();
  await toList(page).selectOption('kotlin');
  await expect(page.getByRole('textbox', { name: 'Generated Kotlin' })).toHaveValue(/data class/);

  const editor = source(page);
  await editor.click();
  await page.keyboard.press('ControlOrMeta+Home');
  await page.keyboard.press('Delete');
  await expect(page.getByText(/Line \d+, column \d+/)).toBeVisible();
  await expect(page.locator('.conv-pick select').first()).toHaveValue('json');
  await expect(toList(page)).toHaveValue('kotlin');

  await page.keyboard.type('{');
  await expect(page.getByText(/^Valid JSON/)).toBeVisible();
  await expect(toList(page)).toHaveValue('kotlin');
});

test('brings the text and the pair back with Ctrl Z after ⇄ (U1)', async ({ page }) => {
  await page.goto('/developer/convert');
  await expect(page.getByText(/^Valid JSON/)).toBeVisible();
  const json = await source(page).inputValue();
  await toList(page).selectOption('typescript');
  await expect(page.getByRole('textbox', { name: 'Generated TypeScript' })).toHaveValue(
    /export interface/,
  );

  await page.getByRole('button', { name: 'Swap', exact: true }).click();
  await expect(page.getByText(/^TypeScript read/)).toBeVisible();
  await expect(toList(page)).toHaveValue('json-example');

  await source(page).click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(source(page)).toHaveValue(json);
  await expect(page.getByText(/^Valid JSON/)).toBeVisible();
  await expect(toList(page)).toHaveValue('typescript');
});

test('says a language is not read yet, and converts nothing', async ({ page }) => {
  await page.goto('/developer/convert');
  await expect(page.getByText(/^Valid JSON/)).toBeVisible();

  await source(page).fill(
    'from dataclasses import dataclass\n\n@dataclass\nclass Tool:\n    id: str\n',
  );
  await expect(page.getByText('Python is not supported yet.')).toBeVisible();
  await expect(page.locator('.conv-pick select').first()).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
});

const SCHEMA = `{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "Tool",
  "type": "object",
  "properties": {
    "id": { "type": "string", "format": "uuid" },
    "family": { "enum": ["pdf", "data"] },
    "owner": { "$ref": "#/$defs/Owner" },
    "next": { "$ref": "https://example.com/next.json" }
  },
  "required": ["id", "family"],
  "$defs": {
    "Owner": { "type": "object", "properties": { "login": { "type": "string" } } }
  }
}`;

test('writes the Java classes of a JSON Schema pasted, nothing fetched (lot 3)', async ({
  page,
  baseURL,
}) => {
  const unexpected = watchNetwork(page, baseURL);
  const violations = watchPolicy(page);
  await page.goto('/developer/convert');
  await expect(page.getByText(/^Valid JSON/)).toBeVisible();

  await source(page).fill(SCHEMA);
  await expect(page.getByText('JSON Schema read · 2 classes, 1 enum')).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'From: JSON Schema, detected' })).toHaveValue(
    'json-schema',
  );
  await expect(toList(page)).toHaveValue('java');
  const java = page.getByRole('textbox', { name: 'Generated Java' });
  await expect(java).toHaveValue(/public class Tool \{/);
  await expect(java).toHaveValue(/public static class Owner \{/);
  await expect(java).toHaveValue(/public enum Family/);
  await expect(page.locator('.conv-loss')).toHaveText(
    'Reference not followed: https://example.com/next.json.',
  );

  await expect(page).toHaveURL(/\/developer\/convert$/);
  expect(unexpected).toEqual([]);
  expect(violations).toEqual([]);
});

test('swaps a JSON Schema to Java into Java to a JSON Schema, and back with Ctrl Z', async ({
  page,
}) => {
  await page.goto('/developer/convert/json-schema-to-java');
  await expect(page.getByText(/^JSON Schema read/)).toBeVisible();
  const schema = await source(page).inputValue();

  await page.getByRole('button', { name: 'Swap', exact: true }).click();
  await expect(source(page)).toHaveValue(/public class Order/);
  await expect(page.getByText(/^Java read/)).toBeVisible();
  await expect(toList(page)).toHaveValue('json-schema');
  await expect(page.getByRole('textbox', { name: 'Generated JSON Schema' })).toHaveValue(
    /"\$schema": "https:\/\/json-schema\.org\/draft\/2020-12\/schema"/,
  );

  await source(page).click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(source(page)).toHaveValue(schema);
  await expect(page.getByText(/^JSON Schema read/)).toBeVisible();
  await expect(toList(page)).toHaveValue('java');
});

test('writes an example JSON and TypeScript from a JSON Schema address (lot 3)', async ({
  page,
}) => {
  await page.goto('/developer/convert/json-schema-to-typescript');
  const ts = page.getByRole('textbox', { name: 'Generated TypeScript' });
  await expect(ts).toHaveValue(/export interface Order \{/);
  await expect(ts).toHaveValue(/note\?: string \| null;/);

  await toList(page).selectOption('json-example');
  await expect(page.getByRole('textbox', { name: 'Generated Example JSON' })).toHaveValue(
    /"total": 42\.5/,
  );
});

test('on a phone, a JSON Schema fits the screen (lot 3, mobile)', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Phone layout only');
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/developer/convert/json-schema-to-java');
  await expect(page.getByText(/^JSON Schema read/)).toBeVisible();

  const pageWidth = await page.evaluate(
    () =>
      (globalThis as unknown as { document: { documentElement: { scrollWidth: number } } }).document
        .documentElement.scrollWidth,
  );
  expect(pageWidth).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
  for (const pick of [page.locator('.conv-pick select').first(), toList(page)]) {
    const box = await pick.boundingBox();
    expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
  }
  await page.getByRole('button', { name: 'Options' }).click();
  await expect(page.getByRole('heading', { name: 'Options' })).toBeVisible();
  await expect(page.getByLabel('Main type name')).toHaveAccessibleDescription(
    'Used when the schema has no title.',
  );
});

test('at 320 px, the name of the source stays whole beside its check mark (lot 3, mobile)', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'Phone layout only');
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/developer/convert/json-schema-to-java');
  await expect(page.getByText(/^JSON Schema read/)).toBeVisible();
  // Room left in the list once its paddings are off, for the text "JSON Schema".
  const room = await page
    .locator('.conv-pick select')
    .first()
    .evaluate((select) => {
      const view = globalThis as unknown as {
        getComputedStyle(element: unknown): Record<string, string>;
        document: {
          createElement(tag: 'canvas'): {
            getContext(kind: '2d'): { font: string; measureText(text: string): { width: number } };
          };
        };
      };
      const style = view.getComputedStyle(select);
      const context = view.document.createElement('canvas').getContext('2d');
      context.font = `${style['fontWeight'] ?? ''} ${style['fontSize'] ?? ''} ${style['fontFamily'] ?? ''}`;
      const free =
        (select as unknown as { clientWidth: number }).clientWidth -
        parseFloat(style['paddingLeft'] ?? '0') -
        parseFloat(style['paddingRight'] ?? '0');
      return free - context.measureText('JSON Schema').width;
    });
  expect(room).toBeGreaterThanOrEqual(0);
  await expect(page.locator('.conv-detected')).toBeVisible();
});
