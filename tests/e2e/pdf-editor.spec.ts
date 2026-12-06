import { readFile } from 'node:fs/promises';

import { expect, test, type Page } from '@playwright/test';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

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

/** The text of every page of a PDF, as pdf.js reads it. */
async function textOf(bytes: Uint8Array): Promise<string[]> {
  const pdf = await getDocument({ data: bytes }).promise;
  const pages: string[] = [];
  for (let index = 1; index <= pdf.numPages; index += 1) {
    const content = await (await pdf.getPage(index)).getTextContent();
    pages.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '));
  }
  return pages;
}

async function openExample(page: Page): Promise<void> {
  await page.goto('/pdf/edit-text');
  await page.getByRole('button', { name: 'Try with an example' }).first().click();
  await expect(page.getByText('Pages · 2')).toBeAttached();
  // The page is drawn and its words read: the overlay has its transform.
  await expect(page.locator('.ed-page-layer > g')).toHaveCount(1);
}

/** Clicks the page at a point given in PDF units (the example is A4, shown at 100 % or less). */
async function clickPdf(page: Page, x: number, y: number): Promise<void> {
  const layer = page.getByRole('img', { name: 'Page 1' });
  const box = await layer.boundingBox();
  if (box === null) {
    throw new Error('No page');
  }
  const scale = box.width / 595;
  await page.mouse.click(box.x + x * scale, box.y + (842 - y) * scale);
}

test.describe('Edit a PDF', () => {
  test('replaces a word and saves a PDF without the old one, with no upload', async ({
    page,
    baseURL,
    isMobile,
  }) => {
    test.skip(isMobile, 'The page is too small to aim at a word on a phone.');
    const unexpected = watchNetwork(page, baseURL);
    await openExample(page);

    await clickPdf(page, 440, 720);
    const field = page.locator('.ed-inline');
    await expect(field).toHaveValue('Villeurbanne');
    await field.fill('Lyon');
    await field.press('Enter');
    await expect(page.getByText('Text replaced.')).toBeVisible();

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Save' }).first().click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('devis-2026-114.pdf');
    const path = await file.path();
    const text = await textOf(new Uint8Array(await readFile(path)));

    // The new word is written at the end of the page content, so it is read after the rest.
    expect(text[0]?.split('Lyon')).toHaveLength(3);
    expect(text.join(' ')).not.toContain('Villeurbanne');
    expect(text[1]).toContain('Conditions générales');
    expect(unexpected).toEqual([]);
  });

  test('covers a line with whiteout and writes over it', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Drawing a zone is checked on a computer.');
    await openExample(page);
    await page.getByRole('button', { name: 'Whiteout' }).click();
    const layer = page.getByRole('img', { name: 'Page 1' });
    const box = await layer.boundingBox();
    if (box === null) {
      throw new Error('No page');
    }
    const scale = box.width / 595;
    await page.mouse.move(box.x + 45 * scale, box.y + (842 - 478) * scale);
    await page.mouse.down();
    await page.mouse.move(box.x + 330 * scale, box.y + (842 - 462) * scale, { steps: 5 });
    await page.mouse.up();
    await page.getByRole('textbox', { name: 'Text' }).fill('Validité du devis : 60 jours');

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Save' }).first().click();
    const text = await textOf(new Uint8Array(await readFile(await (await download).path())));

    expect(text[0]).toContain('60 jours');
    expect(text[0]).not.toContain('30 jours à compter');
  });

  test('keeps the sidebar choice while the document folds it into a rail', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'The rail is a computer layout.');
    await page.setViewportSize({ width: 1024, height: 800 });
    await openExample(page);

    await expect(page.locator('.shell.is-folded')).toBeVisible();
    const kept = await page.evaluate(() =>
      (
        globalThis as unknown as { localStorage: { getItem: (key: string) => string | null } }
      ).localStorage.getItem('zap.sidebar'),
    );
    expect(kept).toBeNull();
  });

  test('opens the tools in a sheet on a phone and saves from the bar', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'The bottom bar is for phones.');
    await openExample(page);

    await page.locator('.ed-phone-bar').getByRole('button', { name: 'Tools' }).click();
    const sheet = page.getByRole('dialog', { name: 'Tools' });
    await sheet.getByRole('button', { name: 'Fill in' }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByText('This PDF has no fields to fill in.')).toBeVisible();

    const download = page.waitForEvent('download');
    await page.locator('.ed-phone-bar').getByRole('button', { name: 'Save' }).click();
    expect((await download).suggestedFilename()).toBe('devis-2026-114.pdf');
  });
});
