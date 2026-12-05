import { readFile } from 'node:fs/promises';

import { PDFDocument } from '@cantoo/pdf-lib';
import { unzipSync } from 'fflate';
import { expect, test, type Download, type Locator, type Page } from '@playwright/test';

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
    .getByLabel(/^(Choose PDF files|Add PDF files)$/)
    .setInputFiles(files.map((file) => ({ ...file, mimeType: 'application/pdf' })));
}

/** The pages of the new PDF: the options of the grid. */
function pages(page: Page): Locator {
  return page.getByRole('option', { name: /^Page \d+:/ });
}

/**
 * Runs `act` with the actions: the panel on a computer, the drawer on a phone (D-045),
 * opened on `row` ("All pages"…) when given, and closed afterwards.
 */
async function withActions(
  page: Page,
  isMobile: boolean,
  act: (actions: Locator) => Promise<void>,
  row?: string,
): Promise<void> {
  if (!isMobile) {
    const panel = page.getByRole('complementary', { name: 'Actions' });
    if (row !== undefined) {
      const section = panel.getByRole('button', { name: row, exact: true });
      if ((await section.getAttribute('aria-expanded')) === 'false') {
        await section.click();
      }
    }
    await act(panel);
    return;
  }
  await page.getByRole('button', { name: 'Actions', exact: true }).click();
  const drawer = page.getByRole('dialog');
  if (row !== undefined) {
    await drawer.getByRole('button', { name: row, exact: true }).click();
  }
  await act(drawer);
  if (await drawer.isVisible()) {
    await drawer.getByRole('button', { name: 'Close' }).click();
  }
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** Saves with the toolbar button (computer) or the save window (phone). */
async function save(page: Page, isMobile: boolean, label: string): Promise<Download> {
  const downloading = page.waitForEvent('download');
  if (isMobile) {
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('dialog', { name: 'Save' }).getByRole('button', { name: label }).click();
  } else {
    await page.getByRole('button', { name: label }).click();
  }
  return downloading;
}

/**
 * Drags `source` onto the left edge of `target` with the mouse, in small steps: a native
 * drag needs a few moves before the browser starts it.
 */
async function dragBefore(page: Page, source: Locator, target: Locator): Promise<void> {
  await target.scrollIntoViewIfNeeded();
  await source.scrollIntoViewIfNeeded();
  const from = await source.boundingBox();
  const to = await target.boundingBox();
  if (from === null || to === null) {
    throw new Error('Nothing to drag, or nowhere to drop');
  }
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 - 20, from.y + from.height / 2, { steps: 5 });
  await page.mouse.move(to.x + 12, to.y + to.height / 2, { steps: 10 });
  await page.mouse.up();
}

async function sizes(download: Download): Promise<number[][]> {
  const result = await PDFDocument.load(await readFile(await download.path()));
  return result.getPages().map((one) => [one.getWidth(), one.getHeight(), one.getRotation().angle]);
}

test('merge two PDFs, rotate, move and copy pages, and save the result, all in the browser', async ({
  page,
  baseURL,
  isMobile,
}) => {
  const unexpected = watchNetwork(page, baseURL);
  await page.goto('/pdf/merge');
  await expect(page.getByRole('heading', { level: 1, name: 'Organize PDF' })).toBeVisible();

  await drop(page, [
    { name: 'devis.pdf', buffer: await makePdf(2, 200) },
    { name: 'annexe.pdf', buffer: await makePdf(1, 400) },
  ]);

  await expect(page.getByText('2 files added.')).toBeAttached();
  await expect(pages(page)).toHaveCount(3);
  // pdf.js drew the previews (those on screen; the others wait until scrolled to).
  await pages(page).first().scrollIntoViewIfNeeded();
  await expect(page.locator('.pg .thumbnail.is-drawn').first()).toBeVisible();

  await page.getByRole('option', { name: 'Page 3: page 1 of annexe.pdf' }).click();
  await withActions(page, isMobile, async (actions) => {
    await actions.getByRole('button', { name: 'Rotate right' }).click();
    await actions.getByRole('button', { name: 'To the start' }).click();
  });
  await expect(page.getByRole('option', { name: /^Page 1: .*rotated 90°$/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  // The menu of a page, from the keyboard.
  await page.getByRole('option', { name: 'Page 3: page 2 of devis.pdf' }).focus();
  await page.keyboard.press('ContextMenu');
  await page.getByRole('menuitem', { name: /^Duplicate/ }).click();
  await expect(pages(page)).toHaveCount(4);

  const download = await save(page, isMobile, 'Save the PDF');

  expect(download.suggestedFilename()).toBe('annexe-merged.pdf');
  expect(await sizes(download)).toEqual([
    [400, 300, 90],
    [200, 300, 0],
    [201, 300, 0],
    [201, 300, 0],
  ]);
  await expect(page.getByRole('status')).toContainText('Ready: annexe-merged.pdf');
  expect(unexpected).toEqual([]);
});

test('a blank page takes the size of the page before it (A12)', async ({ page, isMobile }) => {
  await page.goto('/pdf/organize');
  await drop(page, [{ name: 'plan.pdf', buffer: await makePdf(2, 500) }]);
  const first = page.getByRole('option', { name: 'Page 1: page 1 of plan.pdf' });

  await first.focus();
  await page.keyboard.press('Shift+F10');
  const menu = page.getByRole('menu', { name: 'Actions for page 1' });
  await expect(menu.getByRole('menuitem').first()).toBeFocused();
  await menu.getByRole('menuitem', { name: 'Blank page after' }).click();
  await expect(page.getByRole('option', { name: 'Page 2: blank page' })).toBeFocused();

  const download = await save(page, isMobile, 'Save the PDF');
  expect(await sizes(download)).toEqual([
    [500, 300, 0],
    [500, 300, 0],
    [501, 300, 0],
  ]);
});

test('the page menu closes with Escape and gives the focus back', async ({ page }) => {
  await page.goto('/pdf/organize');
  await drop(page, [{ name: 'a.pdf', buffer: await makePdf(3, 100) }]);
  const second = page.getByRole('option', { name: 'Page 2: page 2 of a.pdf' });

  await second.focus();
  await page.keyboard.press('ContextMenu');
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');

  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(second).toBeFocused();
});

test('drag pages in the grid, and a page of a file into it', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Dragging is a mouse shortcut; on a phone, the actions do the same.');
  await page.goto('/pdf/organize');
  await drop(page, [{ name: 'rapport.pdf', buffer: await makePdf(3, 100) }]);
  await expect(pages(page)).toHaveCount(3);

  await dragBefore(
    page,
    page.getByRole('option', { name: 'Page 1: page 1 of rapport.pdf' }),
    page.getByRole('option', { name: 'Page 3: page 3 of rapport.pdf' }),
  );
  await expect(page.getByRole('option', { name: 'Page 2: page 1 of rapport.pdf' })).toBeVisible();

  await page.getByRole('option', { name: 'Page 3: page 3 of rapport.pdf' }).click();
  await page.keyboard.press('Delete');
  await expect(pages(page)).toHaveCount(2);
  await expect(page.getByRole('status')).toContainText('Page 3 of rapport.pdf removed.');

  const panel = page.getByRole('complementary', { name: 'Actions' });
  await panel.getByRole('button', { name: /^rapport\.pdf/ }).click();
  await dragBefore(
    page,
    panel.getByRole('button', { name: 'Add page 3 of rapport.pdf (not in the new PDF)' }),
    page.getByRole('option', { name: 'Page 1: page 2 of rapport.pdf' }),
  );

  await expect(page.getByRole('option', { name: 'Page 1: page 3 of rapport.pdf' })).toBeVisible();
  await expect(pages(page)).toHaveCount(3);
});

test('split a PDF by ranges into a ZIP', async ({ page, isMobile }) => {
  await page.goto('/pdf/split');
  await drop(page, [{ name: 'rapport.pdf', buffer: await makePdf(5, 100) }]);
  await expect(pages(page)).toHaveCount(5);

  await withActions(
    page,
    isMobile,
    async (actions) => {
      await actions.getByLabel('Ranges', { exact: true }).fill('1-2, 3-');
    },
    isMobile ? 'Split into several files' : undefined,
  );
  await expect(page.getByRole('listbox').getByRole('group')).toHaveCount(2);

  const download = await save(page, isMobile, 'Save 2 PDFs (ZIP)');
  expect(download.suggestedFilename()).toBe('rapport-split.zip');
  // Two PDF files in the ZIP, with the pages of each range.
  const files = unzipSync(new Uint8Array(await readFile(await download.path())));
  const parts = await Promise.all(
    Object.entries(files)
      .sort(([first], [second]) => first.localeCompare(second))
      .map(async ([name, bytes]) => {
        const part = await PDFDocument.load(bytes);
        return [name, part.getPages().map((one) => one.getWidth())];
      }),
  );
  expect(parts).toEqual([
    ['rapport-p1-2.pdf', [100, 101]],
    ['rapport-p3-5.pdf', [102, 103, 104]],
  ]);
});

test('cut by hand between two pages (A15)', async ({ page, isMobile }) => {
  await page.goto('/pdf/split');
  await drop(page, [{ name: 'rapport.pdf', buffer: await makePdf(4, 100) }]);
  await expect(pages(page)).toHaveCount(4);

  await page.getByRole('option', { name: 'Page 3: page 3 of rapport.pdf' }).hover();
  await page.getByTitle('Cut before page 3').click();

  const parts = page.getByRole('listbox').getByRole('group');
  await expect(parts).toHaveCount(2);
  await expect(parts.first()).toHaveAccessibleName('Part 1 pages 1 to 2 rapport-p1-2.pdf');
  const download = await save(page, isMobile, 'Save 2 PDFs (ZIP)');
  expect(download.suggestedFilename()).toBe('rapport-split.zip');
});

test('keep pages typed by number from a long PDF, then split them page by page', async ({
  page,
  isMobile,
}) => {
  await page.goto('/pdf/organize');
  await drop(page, [{ name: 'rapport.pdf', buffer: await makePdf(30, 100) }]);
  await expect(pages(page)).toHaveCount(30);

  await withActions(
    page,
    isMobile,
    async (actions) => {
      await actions.getByLabel('Select by number').fill('12-14');
      await actions.getByRole('button', { name: 'Select', exact: true }).click();
    },
    isMobile ? 'Select by number' : undefined,
  );
  await withActions(page, isMobile, async (actions) => {
    await actions.getByRole('button', { name: 'Keep only' }).click();
  });
  await expect(pages(page)).toHaveCount(3);

  await withActions(
    page,
    isMobile,
    async (actions) => {
      await actions.getByRole('switch', { name: 'Split into several files' }).click();
      await actions.getByRole('radio', { name: 'Page by page' }).check();
    },
    isMobile ? 'Split into several files' : undefined,
  );

  const download = await save(page, isMobile, 'Save 3 PDFs (ZIP)');
  expect(download.suggestedFilename()).toBe('rapport-split.zip');
});

test('refuses a file that is not a PDF, with a clear message', async ({ page }) => {
  await page.goto('/pdf/organize');

  await page.getByLabel('Choose PDF files').setInputFiles({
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

test('the toolbar stays in view while the pages scroll', async ({ page, isMobile }) => {
  test.skip(isMobile, 'On a phone, the bar at the bottom holds the actions.');
  await page.goto('/pdf/organize');
  await drop(page, [{ name: 'rapport.pdf', buffer: await makePdf(40, 100) }]);
  await expect(pages(page)).toHaveCount(40);

  await pages(page).last().scrollIntoViewIfNeeded();

  await expect(page.getByRole('button', { name: 'Save the PDF' })).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Undo (Ctrl+Z)' })).toBeInViewport();
});

test('on a phone, the bar at the bottom opens the actions and gives the focus back', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'The bar at the bottom is for phones.');
  await page.goto('/pdf/organize');
  await drop(page, [{ name: 'a.pdf', buffer: await makePdf(3, 100) }]);
  await page.getByRole('option', { name: 'Page 1: page 1 of a.pdf' }).click();
  const button = page.getByRole('button', { name: 'Actions', exact: true });

  await button.click();
  const drawer = page.getByRole('dialog', { name: '1 page selected' });
  await expect(drawer).toBeVisible();
  await page.keyboard.press('Escape');

  await expect(drawer).toHaveCount(0);
  await expect(button).toBeFocused();
  await expect(page.getByRole('complementary', { name: 'Actions' })).toBeHidden();

  // What just happened shows above the bar at the bottom.
  await page.getByRole('option', { name: 'Page 1: page 1 of a.pdf' }).focus();
  await page.keyboard.press('Delete');
  const status = page.getByRole('status');
  await expect(status).toContainText('Page 1 of a.pdf removed. Ctrl+Z to undo.');
  await expect(status).toBeInViewport({ ratio: 1 });
  const line = await status.boundingBox();
  const bar = await page.locator('.m-bottom').boundingBox();
  expect((line?.y ?? 0) + (line?.height ?? 0)).toBeLessThanOrEqual(bar?.y ?? 0);
});

test.describe('in French', () => {
  test.use({ locale: 'fr-FR' });

  test('speaks French to a French browser, at the English address (D-042)', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/pdf/merge');

    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    await expect(page.getByRole('heading', { level: 1, name: 'Réorganiser PDF' })).toBeVisible();

    await page.getByLabel('Choisir des PDF').setInputFiles({
      name: 'devis.pdf',
      mimeType: 'application/pdf',
      buffer: await makePdf(2, 200),
    });

    await expect(page.getByText('1 fichier ajouté.')).toBeAttached();
    await expect(page.getByLabel('Nom du nouveau PDF')).toHaveValue('devis-fusionne');
    await expect(
      page.getByRole('button', {
        name: isMobile ? 'Enregistrer' : 'Enregistrer le PDF',
        exact: true,
      }),
    ).toBeEnabled();
  });
});
