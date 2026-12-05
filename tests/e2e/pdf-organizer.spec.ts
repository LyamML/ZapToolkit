import { readFile } from 'node:fs/promises';

import { PDFDocument } from '@cantoo/pdf-lib';
import { expect, test, type Page } from '@playwright/test';

/** A PDF whose pages have distinct widths (firstWidth, firstWidth + 1…), to tell them apart. */
async function makePdf(pageCount: number, firstWidth: number): Promise<Buffer> {
  const document = await PDFDocument.create();
  for (let index = 0; index < pageCount; index += 1) {
    document.addPage([firstWidth + index, 300]);
  }
  return Buffer.from(await document.save());
}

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

async function drop(page: Page, files: { name: string; buffer: Buffer }[]): Promise<void> {
  await page
    .getByLabel(/Drop your PDF files here|Add PDF files/)
    .setInputFiles(files.map((file) => ({ ...file, mimeType: 'application/pdf' })));
}

/** The pages of the new PDF: one toggle button each. */
function pages(page: Page) {
  return page.getByRole('button', { name: /^Page \d+:/ });
}

test('merge two PDFs, rotate and copy a page, and save the result, all in the browser', async ({
  page,
  baseURL,
}) => {
  const unexpected = watchNetwork(page, baseURL);
  await page.goto('/pdf/merge');
  await expect(page.getByRole('heading', { level: 1, name: 'Organize PDF' })).toBeVisible();
  // Every entry point opens the same screen, without tabs (D-039).
  await expect(page.getByRole('navigation', { name: 'Tool variants' })).toHaveCount(0);

  await drop(page, [
    { name: 'devis.pdf', buffer: await makePdf(2, 200) },
    { name: 'annexe.pdf', buffer: await makePdf(1, 400) },
  ]);

  await expect(page.getByText('2 files added.')).toBeVisible();
  await expect(pages(page)).toHaveCount(3);
  // pdf.js drew the previews (only those on screen: the others wait until scrolled to).
  // Thumbnails are drawn once in view; on a phone the pages start below the fold.
  await page.locator('.output-page').first().scrollIntoViewIfNeeded();
  await expect(page.locator('.output-page .thumbnail.is-drawn').first()).toBeVisible();

  await page.getByRole('button', { name: 'Move annexe.pdf up' }).click();
  await page.getByRole('button', { name: 'Page 1: page 1 of annexe.pdf' }).click();
  await page
    .getByRole('group', { name: 'Selected pages' })
    .getByRole('button', { name: 'Rotate' })
    .click();
  await expect(page.getByRole('button', { name: /rotated 90°/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // The tools of a page show on hover.
  await page.getByRole('button', { name: 'Page 3: page 2 of devis.pdf' }).hover();
  await page.getByRole('button', { name: 'Duplicate page 3' }).click();
  await expect(pages(page)).toHaveCount(4);

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save the 4-page PDF' }).click();
  const download = await downloading;

  expect(download.suggestedFilename()).toBe('annexe-merged.pdf');
  const result = await PDFDocument.load(await readFile(await download.path()));
  expect(result.getPages().map((p) => [p.getWidth(), p.getRotation().angle])).toEqual([
    [400, 90],
    [200, 0],
    [201, 0],
    [201, 0],
  ]);
  await expect(page.getByRole('status')).toHaveText('Ready: annexe-merged.pdf');
  expect(unexpected).toEqual([]);
});

test('drag a page of a file into the new PDF', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Drag and drop is a mouse shortcut; on a phone, “Choose pages” does it.');
  await page.goto('/pdf/organize');
  await drop(page, [{ name: 'rapport.pdf', buffer: await makePdf(3, 100) }]);
  // A real click, not a forced one: Playwright then scrolls the page out from under the
  // sticky bottom bar, which may cover the last row on a short window.
  await page.getByRole('button', { name: 'Page 3: original page 3' }).hover();
  await page.getByRole('button', { name: 'Remove page 3' }).click();
  await expect(pages(page)).toHaveCount(2);

  const sourcePage = page
    .getByRole('list', { name: 'Pages of rapport.pdf' })
    .getByRole('listitem')
    .nth(2);
  await sourcePage.dragTo(page.getByRole('button', { name: 'Page 1: original page 1' }), {
    targetPosition: { x: 10, y: 60 },
  });

  await expect(page.getByRole('button', { name: 'Page 1: original page 3' })).toBeVisible();
  await expect(pages(page)).toHaveCount(3);
});

test('split a PDF by ranges into a ZIP', async ({ page }) => {
  await page.goto('/pdf/split');
  await drop(page, [{ name: 'rapport.pdf', buffer: await makePdf(5, 100) }]);
  await expect(pages(page)).toHaveCount(5);

  await page.getByLabel('Ranges', { exact: true }).fill('1-2, 3-');
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save the parts' }).click();

  expect((await downloading).suggestedFilename()).toBe('rapport-split.zip');
});

test('keep pages typed by number from a long PDF, then split them page by page', async ({
  page,
}) => {
  await page.goto('/pdf/organize');
  await drop(page, [{ name: 'rapport.pdf', buffer: await makePdf(30, 100) }]);
  await expect(pages(page)).toHaveCount(30);

  await page.getByLabel('Select by number').fill('12-14');
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await page.getByRole('button', { name: 'Keep only' }).click();
  await expect(pages(page)).toHaveCount(3);

  await page.getByRole('button', { name: 'Split into several files' }).click();
  await page.getByRole('radio', { name: 'Page by page' }).check();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save the parts' }).click();

  expect((await downloading).suggestedFilename()).toBe('rapport-split.zip');
});

test('refuses a file that is not a PDF, with a clear message', async ({ page }) => {
  await page.goto('/pdf/organize');

  await page.getByLabel(/Drop your PDF files here/).setInputFiles({
    name: 'photo.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  });

  await expect(page.getByRole('alert')).toContainText('is not a PDF.');
});

test('the example loads from the site itself', async ({ page }) => {
  await page.goto('/pdf/extract');

  await page.getByRole('button', { name: 'Try with an example' }).first().click();

  await expect(pages(page)).toHaveCount(6);
});

test('on a short page the bottom bar sits at the bottom of the window', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1400 });
  await page.goto('/pdf/organize');
  await page.getByRole('button', { name: 'Try with an example' }).first().click();
  await expect(pages(page)).toHaveCount(6);

  const bar = await page.locator('.action-bar').boundingBox();

  expect((bar?.y ?? 0) + (bar?.height ?? 0)).toBeCloseTo(1400, 0);
});

test.describe('in French', () => {
  test.use({ locale: 'fr-FR' });

  test('speaks French to a French browser, at the English address (D-042)', async ({ page }) => {
    await page.goto('/pdf/merge');

    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    await expect(page.getByRole('heading', { level: 1, name: 'Réorganiser PDF' })).toBeVisible();
    await expect(page.getByText('Réunis plusieurs PDF en un seul')).toBeVisible();

    await page.getByLabel(/Dépose tes PDF ici/).setInputFiles({
      name: 'devis.pdf',
      mimeType: 'application/pdf',
      buffer: await makePdf(2, 200),
    });

    await expect(page.getByText('1 fichier ajouté.')).toBeVisible();
    await expect(page.getByText('devis-fusionne.pdf')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Enregistrer le PDF de 2 pages' })).toBeEnabled();
  });
});
