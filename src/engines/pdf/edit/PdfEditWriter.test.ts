import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  type PDFRef,
} from '@cantoo/pdf-lib';

import { forgedJpeg } from '../../image/forgedFiles';
import { scanPage } from '../content/PageContent';
import { layoutText } from '../content/TextLayout';
import { testFontSource } from '../fonts/testing';
import { decodedBytes } from '../pdfObjects';
import type { Edit, EditPlan, ReplaceEdit } from './EditPlan';
import type { LineAnchor } from './LineAlignment';
import {
  formPdf,
  incrementalPdf,
  quotePdf,
  scannedPdf,
  winAnsi,
  wordPerBlockPdf,
} from './fixtures';
import { PdfEditError } from './PdfEditError';
import { PdfEditWriter } from './PdfEditWriter';
import { RemovalVerifier } from './RemovalVerifier';

const fonts = testFontSource();
const writer = new PdfEditWriter(fonts, undefined, () => new Date('2026-12-06T10:00:00Z'));
const encoder = new TextEncoder();

function plan(edits: Edit[], extra: Partial<EditPlan> = {}): EditPlan {
  return { edits, fields: {}, flatten: false, ...extra };
}

async function wordsOf(bytes: Uint8Array, page = 0): Promise<ReturnType<typeof layoutText>> {
  const document = await PDFDocument.load(bytes);
  return layoutText(scanPage(document.context, document.getPage(page)).scan.glyphs);
}

/** Every form the codes of a text can take in a file: raw bytes, hex in either case. */
async function count(file: Uint8Array, codes: Uint8Array): Promise<number> {
  const hexText = [...codes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  let total = 0;
  for (const needle of [codes, encoder.encode(hexText), encoder.encode(hexText.toUpperCase())]) {
    total += await RemovalVerifier.occurrences(file, needle);
  }
  return total;
}

/** A replacement of the word whose text is `text`, as the editor builds it. */
async function replaceWord(
  bytes: Uint8Array,
  text: string,
  by: string,
  page = 0,
): Promise<ReplaceEdit> {
  const { words } = await wordsOf(bytes, page);
  const word = words.find((candidate) => candidate.text === text);
  if (word === undefined) {
    throw new Error(`No word ${text}`);
  }
  return {
    kind: 'replace',
    id: `r-${text}`,
    page,
    glyphIds: word.glyphIds,
    text: by,
    origin: word.origin,
    angle: word.angle,
    style: {
      font: { kind: 'document', fontKey: word.fontKey },
      size: word.size,
      colour: word.fill,
    },
  };
}

const AMOUNT = '1\u00a0200,00\u00a0€';
const NEW_AMOUNT = '1\u00a0250,00\u00a0€';

describe('PdfEditWriter: replacing a text (spec § 6)', () => {
  it.each([
    ['a plain stream', false],
    ['a Flate stream', true],
  ])(
    'removes the old amount from %s and writes the new one in its place',
    async (_label, compressed) => {
      const input = await quotePdf({ compressed });
      const old = winAnsi(AMOUNT);
      expect(await count(input, old)).toBeGreaterThan(0);
      const amount = await replaceWord(input, AMOUNT, NEW_AMOUNT);
      const output = await writer.write(input, plan([amount]));
      expect(await count(output, old)).toBe(0);
      const { words } = await wordsOf(output);
      const written = words.find((word) => word.text === NEW_AMOUNT);
      expect(written?.origin.x).toBeCloseTo(amount.origin.x, 2);
      expect(written?.origin.y).toBeCloseTo(amount.origin.y, 2);
      expect(written?.fontKey).toBe(
        amount.style.font.kind === 'document' ? amount.style.font.fontKey : '',
      );
      expect(words.some((word) => word.text === AMOUNT)).toBe(false);
    },
  );

  it('keeps the same word elsewhere and the glyphs after the removed one in place', async () => {
    const input = await quotePdf();
    const before = await wordsOf(input);
    const edit = await replaceWord(input, 'Bonjour', 'Salut');
    const output = await writer.write(input, plan([edit]));
    const after = await wordsOf(output);
    const lyon = before.words.find(
      (word) =>
        word.text === 'Lyon' &&
        word.lineId === before.words.find((w) => w.text === 'Bonjour')?.lineId,
    );
    expect(lyon).toBeDefined();
    const moved = after.words.find(
      (word) => word.text === 'Lyon' && Math.abs(word.origin.y - (lyon?.origin.y ?? 0)) < 0.01,
    );
    expect(moved?.origin.x).toBeCloseTo(lyon?.origin.x ?? 0, 2);
    expect(after.words.some((word) => word.text === 'Bonjour')).toBe(false);
    expect((await wordsOf(output, 1)).words.some((word) => word.text === 'Lyon')).toBe(true);
  });

  it('replaces a line written one block per word, and leaves the column beside it', async () => {
    const input = await wordPerBlockPdf();
    const { words } = await wordsOf(input);
    const jeanne = words.find((word) => word.text === 'Jeanne');
    const dupont = words.find((word) => word.text === 'Dupont');
    if (jeanne === undefined || dupont === undefined) {
      throw new Error('Fixture words missing');
    }
    const edit: ReplaceEdit = {
      kind: 'replace',
      id: 'r-name',
      page: 0,
      glyphIds: [...jeanne.glyphIds, ...dupont.glyphIds],
      text: 'Marie Durand',
      origin: jeanne.origin,
      angle: jeanne.angle,
      style: { font: { kind: 'document', fontKey: jeanne.fontKey }, size: 12, colour: [0, 0, 0] },
    };
    const output = await writer.write(input, plan([edit]));
    expect(await count(output, winAnsi('Jeanne'))).toBe(0);
    expect(await count(output, winAnsi('Dupont'))).toBe(0);
    const after = await wordsOf(output);
    expect(after.lines.map((line) => line.text)).toContain('Marie Durand');
    expect(after.words.find((word) => word.text === 'Marie')?.origin.x).toBeCloseTo(50, 2);
    expect(after.words.find((word) => word.text === 'Total')?.origin.x).toBeCloseTo(400, 2);
  });

  it('copies a shared XObject before changing it: the other page keeps its text', async () => {
    const input = await quotePdf();
    const edit = await replaceWord(input, 'Conditions', 'Clauses');
    const output = await writer.write(input, plan([edit]));
    expect((await wordsOf(output, 0)).words.some((word) => word.text === 'Conditions')).toBe(false);
    expect((await wordsOf(output, 0)).words.some((word) => word.text === 'Clauses')).toBe(true);
    expect((await wordsOf(output, 1)).words.some((word) => word.text === 'Conditions')).toBe(true);
  });

  it('falls back to Liberation Sans when a character is missing from the subset', async () => {
    const input = await quotePdf();
    const edit = await replaceWord(input, 'Lyon', 'Écully');
    const output = await writer.write(input, plan([edit]));
    const { words } = await wordsOf(output);
    const written = words.find((word) => word.text === 'Écully');
    expect(written).toBeDefined();
    expect(written?.fontKey).not.toBe(
      edit.style.font.kind === 'document' ? edit.style.font.fontKey : '',
    );
    expect(
      await RemovalVerifier.occurrences(output, encoder.encode('LiberationSans')),
    ).toBeGreaterThan(0);
  });

  it('writes in the CID font of the document when it has the glyphs', async () => {
    const input = await quotePdf();
    const edit = await replaceWord(input, 'Ville', 'Lyon');
    const output = await writer.write(input, plan([edit]));
    const { words } = await wordsOf(output);
    const written = words.find(
      (word) =>
        word.text === 'Lyon' &&
        Math.abs(word.origin.y - edit.origin.y) < 0.01 &&
        Math.abs(word.origin.x - edit.origin.x) < 0.01,
    );
    expect(written?.fontKey).toBe(
      edit.style.font.kind === 'document' ? edit.style.font.fontKey : '',
    );
  });

  it('leaves a single revision: the old version of an incremental update is gone', async () => {
    const input = await incrementalPdf();
    const secret = encoder.encode('SECRET');
    expect(await count(input, secret)).toBeGreaterThan(0);
    const edit = await replaceWord(input, 'Public', 'Open');
    const output = await writer.write(input, plan([edit]));
    expect(await count(output, secret)).toBe(0);
    expect(await count(output, encoder.encode('Public'))).toBe(0);
    expect(await RemovalVerifier.problems(output, [])).toEqual([]);
  });

  it('refuses a character no font of Zap has', async () => {
    const input = await quotePdf();
    const edit = await replaceWord(input, 'Lyon', '東京');
    await expect(writer.write(input, plan([edit]))).rejects.toMatchObject({
      code: 'unsupported-character',
      character: '東',
    });
  });

  it('fails safely when a Zap font cannot be loaded', async () => {
    const input = await quotePdf();
    const edit = await replaceWord(input, 'Lyon', 'Écully');
    const offline = new PdfEditWriter({ load: () => Promise.reject(new Error('offline')) });
    await expect(offline.write(input, plan([edit]))).rejects.toMatchObject({
      code: 'font-unavailable',
    });
  });

  it('turns an unreadable input into an editor error', async () => {
    await expect(writer.write(new Uint8Array([1, 2, 3]), plan([]))).rejects.toBeInstanceOf(
      PdfEditError,
    );
  });
});

/** A replacement of a whole line of the first page, as the editor builds it (D-062). */
async function replaceLine(
  bytes: Uint8Array,
  text: string,
  by: string,
  anchor?: LineAnchor,
): Promise<ReplaceEdit> {
  const { words, lines } = await wordsOf(bytes);
  const line = lines.find((candidate) => candidate.text === text);
  const chosen = words.filter((word) => line?.wordIds.includes(word.id) === true);
  const first = chosen[0];
  if (first === undefined) {
    throw new Error(`No line ${text}`);
  }
  return {
    kind: 'replace',
    id: `r-${text}`,
    page: 0,
    glyphIds: chosen.flatMap((word) => word.glyphIds),
    text: by,
    origin: first.origin,
    angle: first.angle,
    style: {
      font: { kind: 'document', fontKey: first.fontKey },
      size: first.size,
      colour: first.fill,
    },
    ...(anchor === undefined ? {} : { anchor }),
  };
}

/** The glyphs drawn on the baseline of a point, in drawing order. */
async function glyphsOnBaseline(bytes: Uint8Array, y: number): Promise<string[]> {
  const document = await PDFDocument.load(bytes);
  return scanPage(document.context, document.getPage(0))
    .scan.glyphs.filter((glyph) => Math.abs(glyph.origin.y - y) < 0.5)
    .map((glyph) => glyph.text);
}

describe('PdfEditWriter: replacing a whole line (D-062)', () => {
  it.each([
    ['in a kerned TJ', 'Bonjour Lyon'],
    ['in a CID font', 'Ville de Lyon'],
  ])(
    'takes out every glyph of a line %s, spaces included, and writes the new one once',
    async (_label, text) => {
      const input = await quotePdf();
      const edit = await replaceLine(input, text, 'Bonjour Lyon et Villeurbanne');
      const output = await writer.write(input, plan([edit]));
      expect((await glyphsOnBaseline(output, edit.origin.y)).join('')).toBe(
        'Bonjour Lyon et Villeurbanne',
      );
      const { lines } = await wordsOf(output);
      const written = lines.find((line) => line.text === 'Bonjour Lyon et Villeurbanne');
      expect(written?.box.x0).toBeCloseTo(edit.origin.x, 1);
      expect(lines.some((line) => line.text === text)).toBe(false);
    },
  );

  it('keeps the centre of a centred line, with the width of the font really used', async () => {
    const input = await quotePdf();
    const old = (await wordsOf(input)).lines.find((line) => line.text === 'Ville de Lyon');
    if (old === undefined) {
      throw new Error('No line');
    }
    const width = old.box.x1 - old.box.x0;
    const edit = await replaceLine(input, 'Ville de Lyon', 'Lyon', { align: 'centre', width });
    const output = await writer.write(input, plan([edit]));
    const written = (await wordsOf(output)).lines.find((line) => line.text === 'Lyon');
    expect(written).toBeDefined();
    const centre = ((written?.box.x0 ?? 0) + (written?.box.x1 ?? 0)) / 2;
    expect(centre).toBeCloseTo((old.box.x0 + old.box.x1) / 2, 0);
    expect(written?.box.y0).toBeCloseTo(old.box.y0, 1);
  });

  it('keeps the right edge of a right-aligned line, in a font of Zap too', async () => {
    const input = await quotePdf();
    const old = (await wordsOf(input)).lines.find((line) => line.text === 'Devis 2026-114');
    if (old === undefined) {
      throw new Error('No line');
    }
    const edit = await replaceLine(input, 'Devis 2026-114', 'Devis 2026-115 bis', {
      align: 'right',
      width: old.box.x1 - old.box.x0,
    });
    const output = await writer.write(input, plan([edit]));
    const written = (await wordsOf(output)).lines.find(
      (line) => line.text === 'Devis 2026-115 bis',
    );
    expect(written?.box.x1).toBeCloseTo(old.box.x1, 0);
  });
});

describe('PdfEditWriter: whiteout (A9)', () => {
  const white = [1, 1, 1] as const;

  it('removes the text under the zone, not the text beside it', async () => {
    const input = await quotePdf();
    const title = (await wordsOf(input)).words.find((word) => word.text === 'Devis');
    const zone = title?.box ?? { x0: 0, y0: 0, x1: 0, y1: 0 };
    const output = await writer.write(
      input,
      plan([{ kind: 'whiteout', id: 'w', page: 0, rect: zone, colour: white }]),
    );
    const { words } = await wordsOf(output);
    expect(words.some((word) => word.text === 'Devis')).toBe(false);
    expect(words.some((word) => word.text === '2026-114')).toBe(true);
    expect(await RemovalVerifier.occurrences(output, encoder.encode('Devis'))).toBe(0);
  });

  it('writes a text in the zone', async () => {
    const input = await quotePdf();
    const output = await writer.write(
      input,
      plan([
        {
          kind: 'whiteout',
          id: 'w',
          page: 0,
          rect: { x0: 40, y0: 740, x1: 200, y1: 770 },
          colour: white,
          text: {
            value: 'Facture',
            style: {
              font: { kind: 'zap', family: 'serif', bold: false, italic: false },
              size: 12,
              colour: [0, 0, 0],
            },
          },
        },
      ]),
    );
    expect((await wordsOf(output)).words.map((word) => word.text)).toContain('Facture');
  });

  it('repaints the pixels of an image under the zone and drops the old image', async () => {
    const input = await scannedPdf();
    const output = await writer.write(
      input,
      plan([
        {
          kind: 'whiteout',
          id: 'w',
          page: 0,
          rect: { x0: 0, y0: 100, x1: 100, y1: 200 },
          colour: [0, 0, 0],
        },
      ]),
    );
    const document = await PDFDocument.load(output);
    const images = document.context
      .enumerateIndirectObjects()
      .map(([, object]) => object)
      .filter(
        (object): object is PDFRawStream =>
          object instanceof PDFRawStream &&
          String(object.dict.get(PDFName.of('Subtype'))) === '/Image',
      );
    expect(images).toHaveLength(1);
    const pixels = decodedBytes(images[0] as PDFRawStream);
    // Rows 0–1 and columns 0–1 (the top-left quarter) are black; the rest stays grey.
    expect([...pixels.subarray(0, 6)]).toEqual([0, 0, 0, 0, 0, 0]);
    expect([...pixels.subarray(6, 12)]).toEqual([200, 200, 200, 200, 200, 200]);
    expect([...pixels.subarray(24, 27)]).toEqual([200, 200, 200]);
  });
});

describe('PdfEditWriter: additions', () => {
  it('adds a text in a font of Zap, readable in the result', async () => {
    const input = await quotePdf();
    const output = await writer.write(
      input,
      plan([
        {
          kind: 'text',
          id: 't',
          page: 1,
          origin: { x: 100, y: 300 },
          text: 'Lu et approuvé\nСпасибо',
          style: {
            font: { kind: 'zap', family: 'sans', bold: true, italic: false },
            size: 11,
            colour: [0.1, 0.1, 0.1],
          },
        },
      ]),
    );
    const { words } = await wordsOf(output, 1);
    expect(words.map((word) => word.text)).toEqual(
      expect.arrayContaining(['Lu', 'et', 'approuvé', 'Спасибо']),
    );
  });

  it('adds an image without its EXIF block, with rotation and opacity', async () => {
    const input = await quotePdf();
    const output = await writer.write(
      input,
      plan([
        {
          kind: 'image',
          id: 'i',
          page: 0,
          rect: { x0: 10, y0: 10, x1: 110, y1: 60 },
          format: 'jpeg',
          bytes: forgedJpeg(),
          rotation: 90,
          opacity: 0.5,
          signature: true,
        },
      ]),
    );
    expect(await RemovalVerifier.occurrences(output, encoder.encode('Exif'))).toBe(0);
    expect(await RemovalVerifier.occurrences(output, encoder.encode('taken by someone'))).toBe(0);
    const document = await PDFDocument.load(output);
    const contents = document.getPage(0).node.Contents();
    const last =
      contents instanceof PDFArray
        ? document.context.lookup(contents.get(contents.size() - 1))
        : contents;
    const text = new TextDecoder().decode(decodedBytes(last as PDFRawStream));
    expect(text).toContain('gs 0 -50 100 0 10 60 cm');
  });

  it('writes each kind of annotation with its appearance', async () => {
    const input = await quotePdf();
    const base = {
      page: 0,
      rect: { x0: 50, y0: 50, x1: 150, y1: 80 },
      colour: [1, 0.8, 0] as const,
      opacity: 0.6,
      width: 2,
    };
    const output = await writer.write(
      input,
      plan([
        { kind: 'annotation', id: 'a1', type: 'highlight', quads: [base.rect], ...base },
        { kind: 'annotation', id: 'a2', type: 'underline', quads: [base.rect], ...base },
        { kind: 'annotation', id: 'a3', type: 'strike', ...base },
        {
          kind: 'annotation',
          id: 'a4',
          type: 'ink',
          paths: [
            [
              { x: 50, y: 50 },
              { x: 80, y: 70 },
            ],
          ],
          ...base,
        },
        { kind: 'annotation', id: 'a5', type: 'square', ...base },
        { kind: 'annotation', id: 'a6', type: 'circle', ...base },
        {
          kind: 'annotation',
          id: 'a7',
          type: 'line',
          paths: [
            [
              { x: 50, y: 50 },
              { x: 150, y: 80 },
            ],
          ],
          ...base,
        },
        {
          kind: 'annotation',
          id: 'a8',
          type: 'arrow',
          paths: [
            [
              { x: 50, y: 50 },
              { x: 150, y: 80 },
            ],
          ],
          ...base,
        },
        { kind: 'annotation', id: 'a9', type: 'note', contents: 'À revoir', ...base },
        { kind: 'annotation', id: 'a10', type: 'line', ...base },
      ]),
    );
    const document = await PDFDocument.load(output);
    const annots = (document.getPage(0).node.Annots()?.asArray() ?? []) as PDFRef[];
    const dicts = annots.map((ref) => document.context.lookup(ref, PDFDict));
    expect(dicts.map((dict) => String(dict.get(PDFName.of('Subtype'))))).toEqual([
      '/Highlight',
      '/Underline',
      '/StrikeOut',
      '/Ink',
      '/Square',
      '/Circle',
      '/Line',
      '/Line',
      '/Text',
      '/Line',
    ]);
    for (const dict of dicts) {
      expect(dict.lookup(PDFName.of('AP'), PDFDict).get(PDFName.of('N'))).toBeDefined();
    }
    expect(String(dicts[7]?.get(PDFName.of('LE')))).toBe('[ /None /OpenArrow ]');
  });
});

describe('PdfEditWriter: forms (A10)', () => {
  it('writes the values of the fields', async () => {
    const output = await writer.write(
      await formPdf(),
      plan([], {
        fields: { name: 'Claire Dubois', agree: true, kind: 'paid', days: '2', unknown: 'x' },
      }),
    );
    const form = (await PDFDocument.load(output)).getForm();
    expect(form.getTextField('name').getText()).toBe('Claire Dubois');
    expect(form.getCheckBox('agree').isChecked()).toBe(true);
    expect(form.getRadioGroup('kind').getSelected()).toBe('paid');
    expect(form.getDropdown('days').getSelected()).toEqual(['2']);
  });

  it('empties fields', async () => {
    const filled = await writer.write(
      await formPdf(),
      plan([], { fields: { name: 'x', agree: true, kind: 'paid', days: '2' } }),
    );
    const output = await writer.write(
      filled,
      plan([], { fields: { name: '', agree: false, kind: '', days: [] } }),
    );
    const form = (await PDFDocument.load(output)).getForm();
    expect(form.getTextField('name').getText()).toBeUndefined();
    expect(form.getCheckBox('agree').isChecked()).toBe(false);
    expect(form.getRadioGroup('kind').getSelected()).toBeUndefined();
  });

  it('flattens the form: no field and no AcroForm left', async () => {
    const output = await writer.write(
      await formPdf(),
      plan([], { fields: { name: 'Claire' }, flatten: true }),
    );
    const document = await PDFDocument.load(output);
    expect(document.catalog.get(PDFName.of('AcroForm'))).toBeUndefined();
    expect(document.getPage(0).node.Annots()?.size() ?? 0).toBe(0);
  });

  it('refuses a value the field font cannot write', async () => {
    await expect(
      writer.write(await formPdf(), plan([], { fields: { name: '東京' } })),
    ).rejects.toMatchObject({
      code: 'unsupported-character',
    });
  });
});
