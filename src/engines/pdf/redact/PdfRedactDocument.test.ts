import { PDFDocument, PDFName } from '@cantoo/pdf-lib';

import { formPdf, quotePdf, scannedPdf } from '../edit/fixtures';
import { PdfError } from '../PdfError';
import { PdfRedactDocument } from './PdfRedactDocument';

/** One page in Helvetica with the given content, and what a case adds to it. */
async function helveticaPdf(
  content: string,
  extra?: (document: PDFDocument) => void,
): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  const context = document.context;
  const font = context.register(
    context.obj({
      Type: 'Font',
      Subtype: 'Type1',
      BaseFont: 'Helvetica',
      Encoding: 'WinAnsiEncoding',
    }),
  );
  const page = document.addPage([400, 400]);
  page.node.set(PDFName.of('Resources'), context.obj({ Font: { F1: font } }));
  page.node.set(PDFName.of('Contents'), context.register(context.flateStream(content)));
  extra?.(document);
  return document.save();
}

describe('PdfRedactDocument', () => {
  it('refuses what the editor refuses (E1–E3)', async () => {
    await expect(
      PdfRedactDocument.open(new TextEncoder().encode('hello'), 'a.pdf'),
    ).rejects.toThrow(PdfError);
  });

  it('finds the occurrences of a text, accents and case ignored', async () => {
    const document = await PdfRedactDocument.open(await quotePdf(), 'devis.pdf');
    const hits = document.search('LYON', { matchCase: false });
    // Page 1: the kerned TJ line and the CID line; page 2: the witness.
    expect(hits.map((hit) => hit.page)).toEqual([0, 0, 1]);
    expect(document.hasText()).toBe(true);
  });

  it('finds the invisible text of an OCR layer, which redaction must cover too', async () => {
    const bytes = await helveticaPdf('BT 3 Tr /F1 12 Tf 50 300 Td (Moreau) Tj ET');
    const document = await PdfRedactDocument.open(bytes, 'scan.pdf');
    expect(document.search('moreau', { matchCase: false })).toHaveLength(1);
    expect(document.text(0).scanned).toBe(false);
  });

  it('says a scanned page has no text to search (A3)', async () => {
    const document = await PdfRedactDocument.open(await scannedPdf(), 'scan.pdf');
    expect(document.text(0)).toMatchObject({ words: [], scanned: true });
    expect(document.hasText()).toBe(false);
    expect(document.search('x', { matchCase: false })).toEqual([]);
  });

  it('gives the visible box of the page', async () => {
    const document = await PdfRedactDocument.open(await helveticaPdf(''), 'a.pdf');
    expect(document.text(0).pageBox).toEqual({ x0: 0, y0: 0, x1: 400, y1: 400 });
  });

  it('reads a page once', async () => {
    const document = await PdfRedactDocument.open(await quotePdf(), 'devis.pdf');
    expect(document.text(1)).toBe(document.text(1));
  });

  it('marks a page it cannot read rather than failing the search', async () => {
    const bytes = await helveticaPdf('BT /F1 12 Tf 50 300 Td (Moreau) Tj ET', (document) => {
      document.getPage(0).node.set(PDFName.of('Contents'), document.context.obj(12));
    });
    const document = await PdfRedactDocument.open(bytes, 'a.pdf');
    expect(document.text(0)).toMatchObject({ words: [], scanned: false });
  });

  it('summarises what the confirmation must mention (E7)', async () => {
    const plain = await PdfRedactDocument.open(await quotePdf(), 'devis.pdf');
    expect(plain.summary()).toEqual({
      pageCount: 2,
      annotations: false,
      form: false,
      signed: false,
    });
    const form = await PdfRedactDocument.open(await formPdf(), 'form.pdf');
    expect(form.summary()).toMatchObject({ annotations: true, form: true, signed: false });
  });

  it('says a document is signed when a signature field has a value', async () => {
    const bytes = await helveticaPdf('', (document) => {
      const context = document.context;
      const signature = context.register(
        context.obj({ FT: 'Sig', T: PDFName.of('sig'), V: context.obj({ Type: 'Sig' }) }),
      );
      document.catalog.set(PDFName.of('AcroForm'), context.obj({ Fields: [signature] }));
    });
    const document = await PdfRedactDocument.open(bytes, 'signed.pdf');
    expect(document.summary()).toMatchObject({ form: true, signed: true });
  });
});
