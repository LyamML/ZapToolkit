import { PDFDocument, PDFName, StandardFonts } from '@cantoo/pdf-lib';

import { incrementalPdf } from './fixtures';
import { PdfGarbageCollector } from './PdfGarbageCollector';
import { RemovalVerifier } from './RemovalVerifier';

const encoder = new TextEncoder();

/** A page that says SECRET in a plain stream, at 20, 100 in Helvetica 12. */
async function secretPage(): Promise<PDFDocument> {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const page = document.addPage([300, 200]);
  const key = page.node.newFontDictionary('F1', font.ref).decodeText();
  page.node.set(
    PDFName.of('Contents'),
    document.context.register(document.context.stream(`BT /${key} 12 Tf 20 100 Td (SECRET) Tj ET`)),
  );
  return document;
}

const SECRET_AREA = { x0: 15, y0: 95, x1: 80, y1: 115 };

/** The same page with its content replaced, the old stream left in the context. */
async function replacedWithoutCollecting(): Promise<PDFDocument> {
  const document = await secretPage();
  document
    .getPage(0)
    .node.set(PDFName.of('Contents'), document.context.register(document.context.stream('')));
  return document;
}

describe('PdfGarbageCollector (spec § 4.3)', () => {
  it('removes the old stream nothing points to any more', async () => {
    const document = await replacedWithoutCollecting();
    expect(PdfGarbageCollector.unreachable(document.context)).toHaveLength(1);
    expect(PdfGarbageCollector.collect(document.context)).toBe(1);
    const bytes = await document.save({ useObjectStreams: false });
    expect(await RemovalVerifier.occurrences(bytes, encoder.encode('SECRET'))).toBe(0);
  });

  it('witness: without it, the removed text stays in the file', async () => {
    const document = await replacedWithoutCollecting();
    const bytes = await document.save({ useObjectStreams: false });
    expect(await RemovalVerifier.occurrences(bytes, encoder.encode('SECRET'))).toBeGreaterThan(0);
    expect(await RemovalVerifier.problems(bytes, [])).toContain('orphan-objects');
  });
});

describe('RemovalVerifier (spec § 6)', () => {
  it('accepts a clean file', async () => {
    const document = await replacedWithoutCollecting();
    PdfGarbageCollector.collect(document.context);
    const bytes = await document.save();
    expect(
      await RemovalVerifier.problems(bytes, [
        { page: 0, areas: [SECRET_AREA], skipLastStream: false },
      ]),
    ).toEqual([]);
  });

  it('flags a glyph still drawn in a removed area', async () => {
    const bytes = await (await secretPage()).save();
    expect(
      await RemovalVerifier.problems(bytes, [
        { page: 0, areas: [SECRET_AREA], skipLastStream: false },
      ]),
    ).toEqual(['text-still-there']);
    expect(
      await RemovalVerifier.problems(bytes, [{ page: 0, areas: [], skipLastStream: false }]),
    ).toEqual([]);
  });

  it('does not check the last stream, which holds what Zap added', async () => {
    // The new text sits where the old one was: only the streams before it are checked.
    const document = await secretPage();
    const page = document.getPage(0);
    const added = page.node.get(PDFName.of('Contents'));
    const cleaned = document.context.register(document.context.stream(''));
    page.node.set(PDFName.of('Contents'), document.context.obj([cleaned, added ?? cleaned]));
    const bytes = await document.save();
    expect(
      await RemovalVerifier.problems(bytes, [
        { page: 0, areas: [SECRET_AREA], skipLastStream: true },
      ]),
    ).toEqual([]);
    expect(
      await RemovalVerifier.problems(bytes, [
        { page: 0, areas: [SECRET_AREA], skipLastStream: false },
      ]),
    ).toEqual(['text-still-there']);
  });

  it('flags a file with several revisions', async () => {
    expect(await RemovalVerifier.problems(await incrementalPdf(), [])).toContain(
      'several-revisions',
    );
  });
});
