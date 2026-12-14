import { zlibSync } from 'fflate';
import { PDFDocument, PDFName, PDFString } from '@cantoo/pdf-lib';

import { PdfError } from '../PdfError';
import { PdfContentLimitError } from '../pdfObjects';
import { formPdf, quotePdf, scannedPdf, wordPerBlockPdf } from './fixtures';
import { EDITOR_LIMITS, PdfEditorDocument } from './PdfEditorDocument';

const noneMissing = (): string[] => [];

async function open(bytes: Uint8Array | Promise<Uint8Array>): Promise<PdfEditorDocument> {
  return PdfEditorDocument.open(await bytes, 'file.pdf');
}

describe('PdfEditorDocument: opening (E1 to E3)', () => {
  it('refuses what is not a PDF', async () => {
    await expect(open(new TextEncoder().encode('hello'))).rejects.toMatchObject({
      code: 'not-a-pdf',
    });
  });

  it('refuses a damaged PDF', async () => {
    await expect(open(new TextEncoder().encode('%PDF-1.7 nothing else'))).rejects.toBeInstanceOf(
      PdfError,
    );
  });

  it('refuses a file over 100 MB without reading it', async () => {
    const huge = new Uint8Array(EDITOR_LIMITS.fileBytes + 1);
    await expect(open(huge)).rejects.toMatchObject({
      code: 'file-too-large',
      fileName: 'file.pdf',
    });
  });

  it('refuses more than 500 pages', async () => {
    const document = await PDFDocument.create();
    for (let page = 0; page < EDITOR_LIMITS.pages + 1; page += 1) {
      document.addPage([10, 10]);
    }
    await expect(open(document.save())).rejects.toMatchObject({ code: 'too-many-pages' });
  });

  it('refuses a document without page', async () => {
    const document = await PDFDocument.create();
    await expect(open(document.save({ addDefaultPage: false }))).rejects.toMatchObject({
      code: 'unreadable',
    });
  });
});

describe('PdfEditorDocument: what the panels show', () => {
  it('lists the fonts of the document with their status', async () => {
    const summary = (await open(quotePdf({ fsType: 0x0002 }))).summary();
    expect(summary.pageCount).toBe(2);
    expect(summary.fonts.find((font) => font.name === 'Helvetica')?.status).toBe('not-embedded');
    expect(summary.fonts.some((font) => font.subset && font.status === 'licence')).toBe(true);
    expect(summary.fields).toEqual([]);
    expect(summary.signed).toBe(false);
  });

  it('lists the form fields with their values and widgets', async () => {
    const summary = (await open(formPdf())).summary();
    expect(summary.fields.map((field) => [field.name, field.kind, field.value])).toEqual([
      ['name', 'text', ''],
      ['agree', 'checkbox', false],
      ['kind', 'radio', ''],
      ['days', 'dropdown', ''],
    ]);
    expect(summary.fields[3]?.options).toEqual(['1', '2', '3']);
    expect(summary.fields[0]?.widgets[0]?.page).toBe(0);
  });

  it('notices an XFA form and a digital signature', async () => {
    const document = await PDFDocument.load(await formPdf());
    const form = document.getForm();
    form.acroForm.dict.set(PDFName.of('XFA'), document.context.obj([]));
    const signature = document.context.obj({ FT: 'Sig', T: PDFString.of('Signed'), V: {} });
    form.acroForm.addField(document.context.register(signature));
    // pdf-lib drops the XFA of a form it updates: the file is saved as is.
    const summary = (await open(document.save({ updateFieldAppearances: false }))).summary();
    expect(summary.xfa).toBe(true);
    expect(summary.fields).toEqual([]);
    expect(summary.signed).toBe(true);
  });
});

describe('PdfEditorDocument: words and search', () => {
  it('gives the words of a page with their replaceability', async () => {
    const document = await open(quotePdf());
    const { words, scanned } = document.text(0);
    expect(scanned).toBe(false);
    expect(words.map((word) => word.text)).toContain('Devis');
    expect(words.every((word) => word.replaceable)).toBe(true);
    expect(document.text(0)).toBe(document.text(0));
  });

  it('gives the visible box of the page, to tell how a line is aligned', async () => {
    const document = await open(quotePdf());
    expect(document.text(0).pageBox).toEqual({ x0: 0, y0: 0, x1: 595, y1: 842 });
  });

  it('keeps the words of one baseline on one line when each sits in its own text block', async () => {
    const { words } = (await open(wordPerBlockPdf())).text(0);
    const lineOf = (text: string): string | undefined =>
      words.find((word) => word.text === text)?.lineId;
    expect(lineOf('Jeanne')).toBeDefined();
    expect(lineOf('Dupont')).toBe(lineOf('Jeanne'));
    expect(lineOf('Total')).toBe(lineOf('Jeanne'));
    expect(lineOf('Lyon')).not.toBe(lineOf('Jeanne'));
  });

  it('finds a text written one block per word as one hit with one box', async () => {
    const document = await open(wordPerBlockPdf());
    const hits = document.search('jeanne dupont');
    expect(hits).toHaveLength(1);
    expect(hits[0]?.wordIds).toHaveLength(2);
  });

  it('says a page with only an image is scanned (E5)', async () => {
    const { words, scanned } = (await open(scannedPdf())).text(0);
    expect(words).toEqual([]);
    expect(scanned).toBe(true);
  });

  it('finds a text across words and pages, accents and case ignored', async () => {
    const document = await open(quotePdf());
    const lyon = document.search('LYON');
    expect(lyon.map((match) => match.page)).toEqual([0, 0, 1]);
    expect(document.search('bonjour lyon')).toHaveLength(1);
    expect(document.search('bonjour lyon')[0]?.wordIds).toHaveLength(2);
    expect(document.search('  ')).toEqual([]);
    expect(document.search('absent')).toEqual([]);
  });
});

describe('PdfEditorDocument: font of a text (spec § 3)', () => {
  it('keeps the document font when it has every glyph', async () => {
    const document = await open(quotePdf());
    const amount = document.text(0).words.find((word) => word.text.startsWith('Total'));
    expect(
      document.check({ kind: 'document', fontKey: amount?.fontKey ?? '' }, 'Total', noneMissing),
    ).toEqual({
      kind: 'document',
    });
  });

  it('falls back with the missing characters', async () => {
    const document = await open(quotePdf());
    const word = document.text(0).words.find((candidate) => candidate.text === 'Total');
    expect(
      document.check({ kind: 'document', fontKey: word?.fontKey ?? '' }, 'École', noneMissing),
    ).toMatchObject({
      kind: 'zap',
      family: 'sans',
      reason: 'missing-glyph',
      missing: ['É'],
    });
  });

  it('gives the reason of a font it cannot use', async () => {
    const document = await open(quotePdf());
    const devis = document.text(0).words.find((word) => word.text === 'Devis');
    expect(
      document.check({ kind: 'document', fontKey: devis?.fontKey ?? '' }, 'Devis', noneMissing),
    ).toMatchObject({
      kind: 'zap',
      reason: 'not-embedded',
    });
    expect(document.check({ kind: 'document', fontKey: '99 0 R' }, 'x', noneMissing)).toMatchObject(
      {
        reason: 'unsupported',
      },
    );
  });

  it('writes in the Liberation family chosen, falls back to Sans, and says when nothing can', async () => {
    const document = await open(quotePdf());
    const serif = { kind: 'zap', family: 'serif', bold: false, italic: true } as const;
    expect(document.check(serif, 'Été', noneMissing)).toMatchObject({
      kind: 'zap',
      family: 'serif',
      reason: undefined,
    });
    // Serif lacks a character Sans has: the answer names Sans, the family really used.
    const serifLacks = (family: string, text: string): string[] =>
      family === 'serif' ? Array.from(text).filter((char) => char === 'Ж') : [];
    expect(document.check(serif, 'Жук', serifLacks)).toMatchObject({
      kind: 'zap',
      family: 'sans',
      italic: true,
    });
    expect(document.check(serif, '東京', (_family, text) => Array.from(text))).toEqual({
      kind: 'impossible',
      missing: ['東', '京'],
    });
  });
});

describe('PdfEditorDocument: hostile pages (review H)', () => {
  it('refuses to read a page whose content inflates past the limit', async () => {
    const source = await PDFDocument.create();
    const page = source.addPage([200, 200]);
    const packed = Uint8Array.from(
      zlibSync(new Uint8Array(70 * 1024 * 1024).fill(0x20), { level: 9 }),
    );
    page.node.set(
      PDFName.of('Contents'),
      source.context.register(
        source.context.stream(packed, { Filter: 'FlateDecode', Length: packed.length }),
      ),
    );
    const document = await PdfEditorDocument.open(await source.save(), 'bomb.pdf');
    expect(() => document.text(0)).toThrow(PdfContentLimitError);
  }, 30_000);
});
