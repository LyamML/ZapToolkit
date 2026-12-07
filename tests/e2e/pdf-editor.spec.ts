import { readFile } from 'node:fs/promises';

import { PDFDocument, PDFName, StandardFonts } from '@cantoo/pdf-lib';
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

/** How many images the first page of a PDF paints. */
async function imagesOnFirstPage(bytes: Uint8Array): Promise<number> {
  const pdf = await getDocument({ data: bytes }).promise;
  const operators = await (await pdf.getPage(1)).getOperatorList();
  return operators.fnArray.filter((op) => op === OPS.paintImageXObject).length;
}

/** The kinds of the annotations of the first page (Highlight, Text…). */
async function annotationsOnFirstPage(bytes: Uint8Array): Promise<string[]> {
  const pdf = await getDocument({ data: bytes }).promise;
  const annotations = (await (await pdf.getPage(1)).getAnnotations()) as { subtype: string }[];
  return annotations.map((annotation) => annotation.subtype);
}

/** Saves with the Save button and gives the bytes of the downloaded file. */
async function save(page: Page): Promise<Uint8Array> {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save' }).first().click();
  return new Uint8Array(await readFile(await (await download).path()));
}

/** One page that is only an image, as a scanner makes it (E5). */
async function scannedPdf(): Promise<Buffer> {
  const document = await PDFDocument.create();
  const photo = await document.embedJpg(await readFile('public/exemples/photo.jpg'));
  const page = document.addPage([595, 842]);
  page.drawImage(photo, { x: 0, y: 0, width: 595, height: 842 });
  return Buffer.from(await document.save());
}

/** A word in a Type 3 font, which Zap cannot write back (E6). */
async function type3Pdf(): Promise<Buffer> {
  const document = await PDFDocument.create();
  const context = document.context;
  const glyph = context.register(context.stream('500 0 0 0 500 700 d1 0 0 500 700 re f'));
  const font = context.register(
    context.obj({
      Type: 'Font',
      Subtype: 'Type3',
      FontBBox: [0, 0, 500, 700],
      FontMatrix: [0.001, 0, 0, 0.001, 0, 0],
      CharProcs: { a: glyph, b: glyph },
      Encoding: { Type: 'Encoding', Differences: [97, PDFName.of('a'), PDFName.of('b')] },
      FirstChar: 97,
      LastChar: 98,
      Widths: [500, 500],
      Resources: {},
    }),
  );
  const page = document.addPage([595, 842]);
  page.node.set(PDFName.of('Resources'), context.obj({ Font: { T3: font } }));
  page.node.set(
    PDFName.of('Contents'),
    context.register(context.stream('BT /T3 24 Tf 100 700 Td (abab) Tj ET')),
  );
  return Buffer.from(await document.save());
}

/** A title centred on an A4 page above a left-aligned paragraph, in Helvetica. */
async function centredTitlePdf(): Promise<Buffer> {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const page = document.addPage([595, 842]);
  const title = 'Annual report';
  const width = font.widthOfTextAtSize(title, 24);
  page.drawText(title, { x: (595 - width) / 2, y: 760, size: 24, font });
  for (const [index, line] of ['First line of the text.', 'Second line.'].entries()) {
    page.drawText(line, { x: 72, y: 700 - index * 16, size: 11, font });
  }
  return Buffer.from(await document.save());
}

/** The pieces of text of the first page with where they start and how wide they are. */
async function itemsOnFirstPage(
  bytes: Uint8Array,
): Promise<{ readonly text: string; readonly x: number; readonly width: number }[]> {
  const pdf = await getDocument({ data: bytes }).promise;
  const content = await (await pdf.getPage(1)).getTextContent();
  return content.items.flatMap((item) =>
    'str' in item ? [{ text: item.str, x: item.transform[4] as number, width: item.width }] : [],
  );
}

/** Enter in the field, once the font of the new text is checked (Confirm is enabled). */
async function confirmWhenChecked(page: Page): Promise<void> {
  await expect(page.getByRole('button', { name: 'Confirm' })).toBeEnabled();
  await page.locator('.ed-inline').press('Enter');
}

async function openFile(page: Page, path: string, name: string, bytes: Buffer): Promise<void> {
  await page.goto(path);
  await page
    .getByLabel('Choose a PDF')
    .first()
    .setInputFiles({ name, mimeType: 'application/pdf', buffer: bytes });
  await expect(page.locator('.ed-page-layer > g')).toHaveCount(1);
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
    // The whole line opens, the word clicked selected: typing replaces only that word.
    const field = page.locator('.ed-inline');
    await expect(field).toHaveValue('69100 Villeurbanne');
    await expect(field).toBeFocused();
    await page.keyboard.type('Lyon');
    await expect(field).toHaveValue('69100 Lyon');
    await field.press('Enter');
    await expect(page.locator('.ed-status .push')).toHaveText('Text replaced.');

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Save' }).first().click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('devis-2026-114.pdf');
    const path = await file.path();
    const text = await textOf(new Uint8Array(await readFile(path)));

    // The new line is written at the end of the page content, so it is read after the rest.
    expect(text[0]?.split('Lyon')).toHaveLength(3);
    expect(text[0]).toContain('69100 Lyon');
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

  test('draws a signature, places it and saves it as an image', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Drawing is checked on a computer.');
    await openExample(page);
    await page.getByRole('button', { name: 'Signature', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Your signature' });
    const pad = dialog.getByRole('img', { name: 'Signature area' });
    const box = await pad.boundingBox();
    if (box === null) {
      throw new Error('No pad');
    }
    await page.mouse.move(box.x + 30, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + 20, { steps: 6 });
    await page.mouse.move(box.x + box.width - 30, box.y + box.height - 20, { steps: 6 });
    await page.mouse.up();
    await dialog.getByRole('button', { name: 'Place the signature' }).click();
    await expect(dialog).toBeHidden();

    await clickPdf(page, 300, 560);
    await expect(page.locator('.ed-status .push')).toHaveText('1 change');
    expect(await imagesOnFirstPage(await save(page))).toBe(1);
  });

  test('types a signature in the handwritten font', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Placing is checked on a computer.');
    await openExample(page);
    await page.getByRole('button', { name: 'Signature', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Your signature' });
    await dialog.getByRole('button', { name: 'Type', exact: true }).click();
    await dialog.getByLabel('Your name').fill('Claire Dubois');
    await dialog.getByRole('button', { name: 'Place the signature' }).click();
    // The handwritten font is Zap's own, loaded only for this.
    expect(
      await page.evaluate(() =>
        (
          globalThis as unknown as { document: { fonts: { check: (font: string) => boolean } } }
        ).document.fonts.check('56px "Zap Caveat"'),
      ),
    ).toBe(true);

    await clickPdf(page, 300, 560);
    expect(await imagesOnFirstPage(await save(page))).toBe(1);
  });

  test('adds an image from a file and places it with a click', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Placing is checked on a computer.');
    await openExample(page);
    await page.getByRole('button', { name: 'Image', exact: true }).click();
    await page.getByLabel('Choose an image').first().setInputFiles('public/exemples/photo.jpg');

    await clickPdf(page, 300, 560);
    await expect(page.locator('.ed-status .push')).toHaveText('1 change');
    // The placed image is chosen: the panel names its file.
    await expect(page.locator('.ed-image-file')).toContainText('photo.jpg');
    expect(await imagesOnFirstPage(await save(page))).toBe(1);
  });

  test('highlights a line and adds a comment, as real annotations', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Dragging over a line is checked on a computer.');
    await openExample(page);
    await page.getByRole('button', { name: 'Annotate', exact: true }).click();
    const layer = page.getByRole('img', { name: 'Page 1' });
    const box = await layer.boundingBox();
    if (box === null) {
      throw new Error('No page');
    }
    const scale = box.width / 595;
    await page.mouse.move(box.x + 48 * scale, box.y + (842 - 470) * scale);
    await page.mouse.down();
    await page.mouse.move(box.x + 320 * scale, box.y + (842 - 470) * scale, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator('.ed-list li')).toHaveCount(1);

    await page.getByRole('button', { name: 'Comment', exact: true }).first().click();
    await clickPdf(page, 500, 600);
    await page.getByRole('textbox', { name: 'Comment' }).fill('To check');

    const kinds = await annotationsOnFirstPage(await save(page));
    expect(kinds).toContain('Highlight');
    expect(kinds).toContain('Text');
  });

  test('finds a word, replaces it from the search, and closes with Escape', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'The search bar is checked on a computer.');
    await openExample(page);
    await page.keyboard.press('Control+f');
    const field = page.getByLabel('Find in the document', { exact: true });
    await expect(field).toBeFocused();
    await field.fill('Villeurbanne');
    await expect(page.locator('.ed-search-count')).toHaveText('1 of 1');

    await page.getByRole('button', { name: 'Replace', exact: true }).click();
    await expect(page.locator('.ed-inline')).toHaveValue('69100 Villeurbanne');
    await page.keyboard.press('Escape');
    await expect(page.locator('.ed-inline')).toHaveCount(0);

    await page.keyboard.press('Control+f');
    await expect(field).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByLabel('Find in the document', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Find in the document (Ctrl F)' })).toBeFocused();
  });

  test('goes back to Select with Escape', async ({ page, isMobile }) => {
    test.skip(isMobile, 'The toolbar is a computer layout.');
    await openExample(page);
    await page.getByRole('button', { name: 'Whiteout', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Select', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('asks before leaving with unsaved changes', async ({ page, isMobile }) => {
    test.skip(isMobile, 'The sidebar is a computer layout.');
    await openExample(page);
    await page.getByRole('button', { name: 'Whiteout', exact: true }).click();
    await page.locator('#ed-page').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Whiteout area' })).toBeVisible();

    page.once('dialog', (dialog) => {
      expect(dialog.message()).toBe('Your changes are not saved.');
      void dialog.dismiss();
    });
    await page.getByRole('link', { name: 'Settings', exact: true }).first().click();
    await expect(page).toHaveURL(/\/pdf\/edit-text$/);

    page.once('dialog', (dialog) => {
      void dialog.accept();
    });
    await page.getByRole('link', { name: 'Settings', exact: true }).first().click();
    await expect(page).toHaveURL(/\/settings$/);
  });

  test('replaces a word with the keyboard alone', async ({ page, isMobile }) => {
    test.skip(isMobile, 'A phone has no keyboard.');
    await openExample(page);
    await page.locator('body').click({ position: { x: 1, y: 1 } });
    await page.keyboard.press('e');
    await expect(page.getByRole('button', { name: 'Replace text', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // Tab goes from the toolbar to the page.
    for (let step = 0; step < 40; step += 1) {
      if ((await page.locator('#ed-page:focus').count()) > 0) {
        break;
      }
      await page.keyboard.press('Tab');
    }
    await expect(page.locator('#ed-page')).toBeFocused();

    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    const field = page.locator('.ed-inline');
    await expect(field).toBeFocused();
    const original = await field.inputValue();
    expect(original).not.toBe('');
    await field.fill('Zapped');
    // The font of the new word is checked first (A4): Confirm says when it is done.
    await expect(page.getByRole('button', { name: 'Confirm' })).toBeEnabled();
    await page.keyboard.press('Enter');
    await expect(page.locator('.ed-status .push')).toHaveText('Text replaced.');

    const download = page.waitForEvent('download');
    await page.keyboard.press('Control+s');
    const text = await textOf(new Uint8Array(await readFile(await (await download).path())));
    expect(text[0]).toContain('Zapped');
  });

  test('offers whiteout on a scanned page (E5)', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Aiming at the page is checked on a computer.');
    await openFile(page, '/pdf/edit-text', 'scan.pdf', await scannedPdf());
    await clickPdf(page, 300, 400);

    await expect(
      page
        .locator('.ed-panel')
        .getByText('This page is a scanned image: it has no text to replace.'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Use whiteout' }).click();
    await expect(page.getByRole('button', { name: 'Whiteout', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('offers whiteout for a text it cannot write back (E6)', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Aiming at a word is checked on a computer.');
    await openFile(page, '/pdf/edit-text', 'type3.pdf', await type3Pdf());
    await clickPdf(page, 130, 710);

    await expect(
      page.locator('.ed-panel').getByText('This text cannot be replaced here.'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Use whiteout' })).toBeVisible();
    await expect(page.locator('.ed-inline')).toHaveCount(0);
  });

  test('opens a replaced line again with its new text and changes it', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Aiming at a line is checked on a computer.');
    await openExample(page);
    await clickPdf(page, 440, 720);
    const field = page.locator('.ed-inline');
    await expect(field).toBeFocused();
    await page.keyboard.type('Lyon');
    await confirmWhenChecked(page);
    await expect(page.locator('.ed-status .push')).toHaveText('Text replaced.');

    await clickPdf(page, 400, 718);
    await expect(field).toHaveValue('69100 Lyon');
    await page.keyboard.type('69003 Lyon');
    await confirmWhenChecked(page);
    await expect(page.locator('.ed-status .push')).toHaveText('Text replaced.');

    const text = (await textOf(await save(page)))[0] ?? '';
    expect(text).toContain('69003 Lyon');
    expect(text).not.toContain('69100');
    expect(text).not.toContain('Villeurbanne');
  });

  test('keeps a centred title centred when it gets longer', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Aiming at a line is checked on a computer.');
    await openFile(page, '/pdf/edit-text', 'report.pdf', await centredTitlePdf());
    await clickPdf(page, 290, 768);
    const field = page.locator('.ed-inline');
    await expect(field).toHaveValue('Annual report');
    await field.press('End');
    await page.keyboard.type(' for 2026');
    await confirmWhenChecked(page);
    await expect(page.locator('.ed-status .push')).toHaveText('Text replaced.');

    const items = await itemsOnFirstPage(await save(page));
    const title = items.find((item) => item.text === 'Annual report for 2026');
    expect(title).toBeDefined();
    expect((title?.x ?? 0) + (title?.width ?? 0) / 2).toBeCloseTo(297.5, 0);
    expect(items.some((item) => item.text === 'Annual report')).toBe(false);
    expect(items.find((item) => item.text.startsWith('First line'))?.x).toBeCloseTo(72, 1);
  });

  test('zooms the page on a phone with the buttons and two fingers, and pans it with one', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'Pinching is for phones.');
    await openExample(page);
    const sheet = page.locator('#ed-page');
    const width = async (): Promise<number> => (await sheet.boundingBox())?.width ?? 0;
    const start = await width();

    await page.getByRole('button', { name: 'Zoom in' }).click();
    await expect.poll(width).toBeGreaterThan(start + 10);
    await page.getByRole('button', { name: 'Zoom out' }).click();
    await expect.poll(width).toBeLessThan(start + 10);
    const before = await width();

    // Two fingers spread apart over the page.
    const box = await sheet.boundingBox();
    if (box === null) {
      throw new Error('No page');
    }
    const cdp = await page.context().newCDPSession(page);
    const y = box.y + box.height / 3;
    const centre = box.x + box.width / 2;
    const fingers = (spread: number) => [
      { x: centre - spread, y, id: 0 },
      { x: centre + spread, y, id: 1 },
    ];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(40) });
    for (let step = 1; step <= 8; step += 1) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: fingers(40 + step * 10),
      });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(width).toBeGreaterThan(before * 1.5);

    // One finger now moves the page in the window, and opens nothing.
    const canvas = page.locator('.ed-canvas');
    const scrolled = async (): Promise<number> =>
      canvas.evaluate((element) => {
        const scroller = element as unknown as { scrollLeft: number; scrollTop: number };
        return scroller.scrollLeft + scroller.scrollTop;
      });
    const was = await scrolled();
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: centre, y: y + 100, id: 2 }],
    });
    for (let step = 1; step <= 6; step += 1) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: centre - step * 15, y: y + 100 - step * 15, id: 2 }],
      });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(scrolled).toBeGreaterThan(was + 50);
    await expect(page.locator('.ed-inline')).toHaveCount(0);
  });
});
