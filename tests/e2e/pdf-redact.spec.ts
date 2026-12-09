import { readFile } from 'node:fs/promises';

import { expect, test, type Page } from '@playwright/test';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';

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

/** Anything the Content-Security-Policy of the preview refused. */
function watchPolicy(page: Page): string[] {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (/Content Security Policy|Content-Security-Policy/i.test(message.text())) {
      violations.push(message.text());
    }
  });
  return violations;
}

/** The text of every page of a PDF, as pdf.js reads it. */
async function textOf(bytes: Uint8Array): Promise<string[]> {
  const pdf = await getDocument({ data: bytes.slice() }).promise;
  const pages: string[] = [];
  for (let index = 1; index <= pdf.numPages; index += 1) {
    const content = await (await pdf.getPage(index)).getTextContent();
    pages.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '));
  }
  return pages;
}

/** The pixels of the one image a redrawn page is made of, with how they are laid out. */
interface PageBitmap {
  readonly width: number;
  readonly height: number;
  /** Brightness 0 to 255 of the pixel at a column and a row (row 0 is the top). */
  readonly at: (column: number, row: number) => number;
}

async function bitmapOfPage(bytes: Uint8Array, pageNumber: number): Promise<PageBitmap> {
  const pdf = await getDocument({ data: bytes.slice() }).promise;
  const page = await pdf.getPage(pageNumber);
  const operators = await page.getOperatorList();
  const index = operators.fnArray.indexOf(OPS.paintImageXObject);
  if (index < 0) {
    throw new Error(`Page ${String(pageNumber)} paints no image`);
  }
  const name = (operators.argsArray[index] as string[])[0];
  const image = await new Promise<{ data: Uint8ClampedArray; width: number; height: number }>(
    (resolve) => {
      page.objs.get(name, resolve);
    },
  );
  const channels = image.data.length / (image.width * image.height);
  return {
    width: image.width,
    height: image.height,
    at: (column, row) => {
      const start = (row * image.width + column) * channels;
      return image.data[start] ?? 255;
    },
  };
}

/** How many pixels of a box, given in PDF units on an A4 page, are darker than a threshold. */
function darkShare(
  bitmap: PageBitmap,
  box: { x0: number; y0: number; x1: number; y1: number },
): { dark: number; total: number } {
  const scale = bitmap.width / 595;
  let dark = 0;
  let total = 0;
  for (
    let row = Math.floor((842 - box.y1) * scale);
    row < Math.ceil((842 - box.y0) * scale);
    row += 1
  ) {
    for (let column = Math.floor(box.x0 * scale); column < Math.ceil(box.x1 * scale); column += 1) {
      total += 1;
      if (bitmap.at(column, row) < 80) {
        dark += 1;
      }
    }
  }
  return { dark, total };
}

async function openExample(page: Page): Promise<void> {
  await page.goto('/pdf/redact');
  await page.getByRole('button', { name: 'Try with an example' }).first().click();
  await expect(page.getByText('Pages · 4')).toBeAttached();
  // The page is drawn: its overlay has its transform.
  await expect(page.locator('.ed-page-layer > g')).toHaveCount(1);
}

/** Types the text to hide and waits for its occurrences. */
async function searchFor(page: Page, text: string): Promise<void> {
  await page.getByRole('textbox', { name: 'Text to hide' }).fill(text);
  await expect(page.getByText(/found, on/)).toBeVisible();
}

test.describe('Redact a PDF', () => {
  test('hides a name and a zone, checks the new file and saves it', async ({
    page,
    baseURL,
    isMobile,
  }) => {
    test.skip(isMobile, 'Drawing a zone is checked on a computer.');
    const unexpected = watchNetwork(page, baseURL);
    const violations = watchPolicy(page);
    await openExample(page);

    await searchFor(page, 'Moreau');
    await page.getByRole('button', { name: /^Hide the \d+$/ }).click();
    await expect(page.getByText('Page 1: 1 zone')).toBeVisible();

    // A zone drawn by hand over the price, on page 3 (its first line sits at 710 units).
    await page.getByRole('button', { name: /^Page 3/ }).click();
    await page.getByRole('button', { name: 'Draw a zone' }).click();
    const layer = page.getByRole('img', { name: 'Page 3' });
    const box = await layer.boundingBox();
    if (box === null) {
      throw new Error('No page');
    }
    const scale = box.width / 595;
    const at = (pdfX: number, pdfY: number): [number, number] => [
      box.x + pdfX * scale,
      box.y + (842 - pdfY) * scale,
    ];
    await page.mouse.move(...at(52, 726));
    await page.mouse.down();
    await page.mouse.move(...at(520, 704), { steps: 6 });
    await page.mouse.up();
    await expect(page.getByText('Page 3: 1 zone')).toBeVisible();

    await page
      .getByRole('button', { name: /^Redact \d+ pages…$/ })
      .first()
      .click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await dialog.getByRole('button', { name: 'Redact', exact: true }).click();

    await expect(page.getByText('Text removed from the file')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText('“Moreau” removed from the file’s text')).toBeVisible();

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Save' }).first().click();
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('contrat-exemple-redacted.pdf');
    const bytes = new Uint8Array(await readFile(await saved.path()));

    // The name is gone from every page and from the bytes themselves, not only hidden.
    const pages = await textOf(bytes);
    expect(pages.join(' ')).not.toContain('Moreau');
    expect(Buffer.from(bytes).toString('latin1')).not.toContain('Moreau');
    // Every page had a zone: the price and the IBAN are gone with the text of their pages.
    expect(pages.join(' ')).not.toContain('4 800');
    expect(pages.join(' ')).not.toContain('FR76');

    // The pages are real images, not blank ones: black where the zone was, text elsewhere.
    const price = await bitmapOfPage(bytes, 3);
    const inside = darkShare(price, { x0: 70, y0: 708, x1: 500, y1: 722 });
    expect(inside.dark / inside.total).toBeGreaterThan(0.97);
    const rest = darkShare(price, { x0: 50, y0: 630, x1: 560, y1: 695 });
    expect(rest.dark).toBeGreaterThan(100);
    expect(rest.dark / rest.total).toBeLessThan(0.3);
    const margin = darkShare(price, { x0: 0, y0: 0, x1: 595, y1: 200 });
    expect(margin.dark).toBe(0);
    expect(unexpected).toEqual([]);
    expect(violations).toEqual([]);
  });

  test('keeps a PDF handed over by the editor, in memory only', async ({
    page,
    baseURL,
    isMobile,
  }) => {
    test.skip(isMobile, 'The editor bar is a computer layout.');
    const unexpected = watchNetwork(page, baseURL);
    await page.goto('/pdf/edit-text');
    await page.getByRole('button', { name: 'Try with an example' }).first().click();
    await expect(page.getByText('Pages · 2')).toBeAttached();

    await page.getByRole('button', { name: 'Redact ↗' }).first().click();

    await expect(page).toHaveURL(/\/pdf\/redact$/);
    await expect(page.getByText('Pages · 2')).toBeAttached();
    expect(new URL(page.url()).search).toBe('');
    expect(
      await page.evaluate(
        () =>
          (globalThis as unknown as { sessionStorage: { length: number } }).sessionStorage.length,
      ),
    ).toBe(0);
    expect(unexpected).toEqual([]);
  });

  test('is usable on a phone: zone and redact in the bar above the navigation', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'The bottom bar is for phones.');
    await openExample(page);

    const bar = page.locator('.ed-phone-bar');
    await expect(bar.getByRole('button', { name: 'Zone' })).toBeVisible();
    await expect(bar.getByRole('button', { name: 'Redact…' })).toBeDisabled();
    const overflow = await page
      .locator('html')
      .evaluate((root) => (root as unknown as { scrollWidth: number }).scrollWidth);
    expect(overflow).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);

    // The name of the tool is whole, and the search sheet shows "Hide" without scrolling.
    const title = await page
      .locator('.tool-band h1')
      .evaluate(
        (h1) =>
          (h1 as unknown as { scrollWidth: number; clientWidth: number }).scrollWidth <=
          (h1 as unknown as { clientWidth: number }).clientWidth,
      );
    expect(title).toBe(true);
    await page.getByRole('button', { name: /^Find a text/ }).click();
    await page.getByRole('textbox', { name: 'Text to hide' }).fill('Moreau');
    await expect(page.getByRole('button', { name: /^Hide the \d+$/ })).toBeInViewport();

    await bar.getByRole('button', { name: 'Zone' }).click();
    await expect(page.getByText('Press and hold, then drag')).toBeVisible();
  });
});
