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
    .getByLabel(/Dépose tes PDF ici|Ajouter des PDF/)
    .setInputFiles(files.map((file) => ({ ...file, mimeType: 'application/pdf' })));
}

/** The pages of the new PDF: one toggle button each. */
function pages(page: Page) {
  return page.getByRole('button', { name: /^Page \d+ :/ });
}

test('merge two PDFs, rotate and copy a page, and save the result, all in the browser', async ({
  page,
  baseURL,
}) => {
  const unexpected = watchNetwork(page, baseURL);
  await page.goto('/pdf/fusionner');
  await expect(page.getByRole('heading', { level: 1, name: 'Réorganiser PDF' })).toBeVisible();
  // Every entry point opens the same screen, without tabs (D-039).
  await expect(page.getByRole('navigation', { name: 'Variantes de l’outil' })).toHaveCount(0);

  await drop(page, [
    { name: 'devis.pdf', buffer: await makePdf(2, 200) },
    { name: 'annexe.pdf', buffer: await makePdf(1, 400) },
  ]);

  await expect(page.getByText('2 fichiers ajoutés.')).toBeVisible();
  await expect(pages(page)).toHaveCount(3);
  // pdf.js drew the previews (only those on screen: the others wait until scrolled to).
  // Thumbnails are drawn once in view; on a phone the pages start below the fold.
  await page.locator('.output-page').first().scrollIntoViewIfNeeded();
  await expect(page.locator('.output-page .thumbnail.is-drawn').first()).toBeVisible();

  await page.getByRole('button', { name: 'Monter annexe.pdf' }).click();
  await page.getByRole('button', { name: 'Page 1 : page 1 de annexe.pdf' }).click();
  await page
    .getByRole('group', { name: 'Pages sélectionnées' })
    .getByRole('button', { name: 'Pivoter' })
    .click();
  await expect(page.getByRole('button', { name: /pivotée de 90°/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // The tools of a page show on hover.
  await page.getByRole('button', { name: 'Page 3 : page 2 de devis.pdf' }).hover();
  await page.getByRole('button', { name: 'Dupliquer la page 3' }).click();
  await expect(pages(page)).toHaveCount(4);

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Enregistrer le PDF de 4 pages' }).click();
  const download = await downloading;

  expect(download.suggestedFilename()).toBe('annexe-fusionne.pdf');
  const result = await PDFDocument.load(await readFile(await download.path()));
  expect(result.getPages().map((p) => [p.getWidth(), p.getRotation().angle])).toEqual([
    [400, 90],
    [200, 0],
    [201, 0],
    [201, 0],
  ]);
  await expect(page.getByRole('status')).toHaveText('C’est prêt : annexe-fusionne.pdf');
  expect(unexpected).toEqual([]);
});

test('drag a page of a file into the new PDF', async ({ page, isMobile }) => {
  test.skip(
    isMobile,
    'Drag and drop is a mouse shortcut; on a phone, « Choisir des pages » does it.',
  );
  await page.goto('/pdf/organiser');
  await drop(page, [{ name: 'rapport.pdf', buffer: await makePdf(3, 100) }]);
  // A real click, not a forced one: Playwright then scrolls the page out from under the
  // sticky bottom bar, which may cover the last row on a short window.
  await page.getByRole('button', { name: 'Page 3 : page 3 d’origine' }).hover();
  await page.getByRole('button', { name: 'Retirer la page 3' }).click();
  await expect(pages(page)).toHaveCount(2);

  const sourcePage = page
    .getByRole('list', { name: 'Pages de rapport.pdf' })
    .getByRole('listitem')
    .nth(2);
  await sourcePage.dragTo(page.getByRole('button', { name: 'Page 1 : page 1 d’origine' }), {
    targetPosition: { x: 10, y: 60 },
  });

  await expect(page.getByRole('button', { name: 'Page 1 : page 3 d’origine' })).toBeVisible();
  await expect(pages(page)).toHaveCount(3);
});

test('split a PDF by ranges into a ZIP', async ({ page }) => {
  await page.goto('/pdf/decouper');
  await drop(page, [{ name: 'rapport.pdf', buffer: await makePdf(5, 100) }]);
  await expect(pages(page)).toHaveCount(5);

  await page.getByLabel('Plages', { exact: true }).fill('1-2, 3-');
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Enregistrer les parties' }).click();

  expect((await downloading).suggestedFilename()).toBe('rapport-decoupe.zip');
});

test('keep pages typed by number from a long PDF, then split them page by page', async ({
  page,
}) => {
  await page.goto('/pdf/organiser');
  await drop(page, [{ name: 'rapport.pdf', buffer: await makePdf(30, 100) }]);
  await expect(pages(page)).toHaveCount(30);

  await page.getByLabel('Sélectionner par numéros').fill('12-14');
  await page.getByRole('button', { name: 'Sélectionner', exact: true }).click();
  await page.getByRole('button', { name: 'Garder seulement' }).click();
  await expect(pages(page)).toHaveCount(3);

  await page.getByRole('button', { name: 'Découper en plusieurs fichiers' }).click();
  await page.getByRole('radio', { name: 'Page par page' }).check();
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Enregistrer les parties' }).click();

  expect((await downloading).suggestedFilename()).toBe('rapport-decoupe.zip');
});

test('refuses a file that is not a PDF, with a clear message', async ({ page }) => {
  await page.goto('/pdf/organiser');

  await page.getByLabel(/Dépose tes PDF ici/).setInputFiles({
    name: 'photo.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  });

  await expect(page.getByRole('alert')).toContainText('n’est pas un PDF.');
});

test('the example loads from the site itself', async ({ page }) => {
  await page.goto('/pdf/extraire');

  await page.getByRole('button', { name: 'Essayer avec un exemple' }).first().click();

  await expect(pages(page)).toHaveCount(6);
});

test('on a short page the bottom bar sits at the bottom of the window', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1400 });
  await page.goto('/pdf/organiser');
  await page.getByRole('button', { name: 'Essayer avec un exemple' }).first().click();
  await expect(pages(page)).toHaveCount(6);

  const bar = await page.locator('.action-bar').boundingBox();

  expect((bar?.y ?? 0) + (bar?.height ?? 0)).toBeCloseTo(1400, 0);
});
