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
    .getByLabel(/Choisir des fichiers|Ajouter des fichiers/)
    .setInputFiles(files.map((file) => ({ ...file, mimeType: 'application/pdf' })));
}

test('merge two PDFs, rotate a page and download the result, all in the browser', async ({
  page,
  baseURL,
}) => {
  const unexpected = watchNetwork(page, baseURL);
  await page.goto('/pdf/fusionner');
  await expect(page.getByRole('heading', { level: 1, name: 'Fusionner des PDF' })).toBeVisible();

  await drop(page, [
    { name: 'devis.pdf', buffer: await makePdf(2, 200) },
    { name: 'annexe.pdf', buffer: await makePdf(1, 400) },
  ]);

  await expect(page.getByText('2 fichiers ajoutés.')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /^Page \d+/ })).toHaveCount(3);
  // pdf.js drew the previews (only those on screen: the others wait until scrolled to).
  await page.locator('.page-card').first().scrollIntoViewIfNeeded();
  await expect(page.locator('.thumbnail.is-drawn').first()).toBeVisible();

  await page.getByRole('button', { name: 'Monter annexe.pdf' }).click();
  await page.getByRole('checkbox', { name: 'Page 1 : page 1 de annexe.pdf' }).check();
  await page.getByRole('button', { name: 'Pivoter à droite' }).click();
  await expect(page.getByRole('checkbox', { name: /pivotée de 90°/ })).toBeChecked();

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Télécharger le PDF fusionné' }).click();
  const download = await downloading;

  expect(download.suggestedFilename()).toBe('annexe-fusionne.pdf');
  const result = await PDFDocument.load(await readFile(await download.path()));
  expect(result.getPages().map((p) => [p.getWidth(), p.getRotation().angle])).toEqual([
    [400, 90],
    [200, 0],
    [201, 0],
  ]);
  await expect(page.getByRole('status')).toHaveText('C’est prêt : annexe-fusionne.pdf');
  expect(unexpected).toEqual([]);
});

test('split a PDF by ranges into a ZIP', async ({ page }) => {
  await page.goto('/pdf/decouper');
  await drop(page, [{ name: 'rapport.pdf', buffer: await makePdf(5, 100) }]);
  await expect(page.getByRole('checkbox', { name: /^Page \d+/ })).toHaveCount(5);

  await page.getByLabel('Plages', { exact: true }).fill('1-2, 3-');
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Télécharger les parties' }).click();

  expect((await downloading).suggestedFilename()).toBe('rapport-decoupe.zip');
});

test('refuses a file that is not a PDF, with a clear message', async ({ page }) => {
  await page.goto('/pdf/organiser');

  await page.getByLabel('Choisir des fichiers').setInputFiles({
    name: 'photo.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  });

  await expect(page.getByRole('alert')).toContainText("n'est pas un PDF.");
});

test('the example loads from the site itself', async ({ page }) => {
  await page.goto('/pdf/extraire');

  await page.getByRole('button', { name: 'Essayer avec un exemple' }).click();

  await expect(page.getByRole('checkbox', { name: /^Page \d+/ })).toHaveCount(6);
});

test('the home page leads to the tools without reloading', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('link', { name: /Découper un PDF/ }).click();

  await expect(page).toHaveURL(/\/pdf\/decouper$/);
  await expect(page).toHaveTitle('Découper un PDF – zap');
});
