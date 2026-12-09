import { PDFDict, PDFDocument, PDFName, PDFNumber } from '@cantoo/pdf-lib';

import { quotePdf, scannedPdf } from '../edit/fixtures';
import { scanPage } from './PageContent';

async function scanOf(bytes: Uint8Array, pageIndex = 0): Promise<ReturnType<typeof scanPage>> {
  const document = await PDFDocument.load(bytes);
  return scanPage(document.context, document.getPage(pageIndex));
}

function textOf(glyphs: readonly { text: string }[]): string {
  return glyphs.map((glyph) => glyph.text).join('');
}

describe('scanPage', () => {
  it('reads a Form the page tree hands down to a page without resources', async () => {
    const document = await PDFDocument.create();
    const context = document.context;
    const font = context.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica' });
    const form = context.register(
      context.stream('BT /F1 12 Tf 50 300 Td (Hidden) Tj ET', {
        Type: 'XObject',
        Subtype: 'Form',
        BBox: [0, 0, 400, 400],
        Resources: { Font: { F1: font } },
      }),
    );
    const page = document.addPage([400, 400]);
    page.node.delete(PDFName.of('Resources'));
    page.node.set(PDFName.of('Contents'), context.register(context.stream('/Fm1 Do')));
    document.catalog
      .lookup(PDFName.of('Pages'), PDFDict)
      .set(PDFName.of('Resources'), context.obj({ XObject: { Fm1: form } }));
    const { scan } = await scanOf(await document.save());
    expect(textOf(scan.glyphs)).toBe('Hidden');
  });
  it('finds the text of each font, with its stream and operation', async () => {
    const { scan } = await scanOf(await quotePdf());
    const page = scan.glyphs.filter((glyph) => glyph.stream === '');
    expect(textOf(page)).toBe('Devis 2026-114Total 1\u00a0200,00\u00a0€Bonjour LyonVille de Lyon');
    const inForm = scan.glyphs.filter((glyph) => glyph.stream.startsWith('Fx@'));
    expect(textOf(inForm)).toBe('Conditions');
    expect([...scan.streams.keys()].some((key) => key.startsWith('Fx@'))).toBe(true);
  });

  it('places glyphs where the text matrix puts them', async () => {
    const { scan } = await scanOf(await quotePdf());
    const title = scan.glyphs.find((glyph) => glyph.text === 'D');
    expect(title?.origin.x).toBeCloseTo(50);
    expect(title?.origin.y).toBeCloseTo(750);
    expect(title?.size).toBeCloseTo(12);
    expect(title?.box.y1).toBeGreaterThan(758);
    const e = scan.glyphs.find((glyph) => glyph.stream === '' && glyph.text === 'e');
    // Helvetica "D" is 722 units wide.
    expect(e?.origin.x).toBeCloseTo(50 + 12 * 0.722);
  });

  it('follows TJ adjustments', async () => {
    const { scan } = await scanOf(await quotePdf());
    const n = scan.glyphs.find((glyph) => glyph.text === 'n' && glyph.item === 0);
    const j = scan.glyphs.find((glyph) => glyph.text === 'j');
    expect(n?.text).toBe('n');
    expect(j?.text).toBe('j');
    expect(j?.item).toBe(2);
    // The -20 moves "jour" 0.2 pt to the right of where "Bon" ended.
    const nEnd = (n?.origin.x ?? 0) + ((n?.box.x1 ?? 0) - (n?.box.x0 ?? 0));
    expect((j?.origin.x ?? 0) - nEnd).toBeCloseTo(0.2, 1);
  });

  it('records the colour and the TJ number that replaces a glyph', async () => {
    const { scan } = await scanOf(await quotePdf());
    const ville = scan.glyphs.find((glyph) => glyph.text === 'V');
    expect(ville?.fill).toEqual([0.2, 0.2, 0.2]);
    const d = scan.glyphs.find((glyph) => glyph.text === 'D');
    expect(d?.tjAdjust).toBeCloseTo(-722);
  });

  it('finds images and no text on a scanned page', async () => {
    const { scan } = await scanOf(await scannedPdf());
    expect(scan.glyphs).toHaveLength(0);
    expect(scan.images).toHaveLength(1);
    expect(scan.images[0]?.box).toEqual({ x0: 0, y0: 0, x1: 200, y1: 200 });
  });

  it('reads inline fonts and XObjects, a content array, and skips what is not drawable', async () => {
    const document = await PDFDocument.create();
    const context = document.context;
    const font = { Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica' };
    const page = document.addPage([300, 300]);
    const form = context.stream('BT /F1 10 Tf (in) Tj ET', {
      Type: 'XObject',
      Subtype: 'Form',
      Matrix: [1, 0, 0, 1, 50, 60],
    });
    const postScript = context.stream('', { Type: 'XObject', Subtype: 'PS' });
    const broken = context.stream('BT (never closed', { Type: 'XObject', Subtype: 'Form' });
    page.node.set(
      PDFName.of('Resources'),
      context.obj({ Font: { F1: font }, XObject: { Fm: form, Ps: postScript, Fb: broken } }),
    );
    page.node.set(
      PDFName.of('Contents'),
      context.obj([
        context.register(context.stream('BT /F1 10 Tf 5 5 Td (out) Tj ET')),
        PDFNumber.of(3),
        context.register(context.stream('/Fm Do /Ps Do /Missing Do /Fb Do')),
      ]),
    );
    const { scan } = scanPage(context, page);
    expect(scan.glyphs.map((glyph) => glyph.text).join('')).toBe('outin');
    const inner = scan.glyphs.find((glyph) => glyph.text === 'i');
    expect(inner?.origin).toEqual({ x: 50, y: 60 });
    expect(inner?.stream).toMatch(/^Fm@/);
  });

  it('reads a page without resources or content', async () => {
    const document = await PDFDocument.create();
    const page = document.addPage([100, 100]);
    page.node.delete(PDFName.of('Resources'));
    const { scan } = scanPage(document.context, page);
    expect(scan.glyphs).toEqual([]);
  });
});
