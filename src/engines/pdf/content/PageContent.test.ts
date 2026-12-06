import { PDFDocument } from '@cantoo/pdf-lib';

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
  it('finds the text of each font, with its stream and operation', async () => {
    const { scan } = await scanOf(await quotePdf());
    const page = scan.glyphs.filter((glyph) => glyph.stream === '');
    expect(textOf(page)).toBe('Devis 2026-114Total 1\u00a0200,00\u00a0€Bonjour LyonVille de Lyon');
    const inForm = scan.glyphs.filter((glyph) => glyph.stream === 'Fx');
    expect(textOf(inForm)).toBe('Conditions');
    expect(scan.streams.has('Fx')).toBe(true);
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
});
