import { Encodings } from '@cantoo/pdf-lib/standard-fonts';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRef,
  StandardFonts,
  type PDFPage,
} from '@cantoo/pdf-lib';

import { EmbeddedTrueType } from '../fonts/EmbeddedTrueType';
import { liberationSans, withFsType } from '../fonts/testing';
import { TrueTypeFont } from '../fonts/TrueTypeFont';

/**
 * Test helpers: PDF files made for Zap's tests, with the cases of spec § 6 (text in `Tj` and
 * in kerned `TJ`, a subset TrueType font, a CID `Identity-H` font, Helvetica not embedded,
 * a Form XObject shared by two pages, compressed and plain streams, a scanned page, a form,
 * an incremental update that keeps an old version of a word).
 */

const encoder = new TextEncoder();

export function winAnsi(text: string): Uint8Array {
  return Uint8Array.from(
    Array.from(text).map(
      (char) => Encodings.WinAnsi.encodeUnicodeCodePoint(char.codePointAt(0) ?? 0).code,
    ),
  );
}

function hex(bytes: Uint8Array): string {
  return `<${[...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')}>`;
}

/** The characters kept in the subset font: no capital É, as in the mock-up (screen 3 bis). */
export const SUBSET_ALPHABET = 'Total 0123456789,€\u00a0BonjurLyVil-éèàçDvsTTCHAz';

/** A simple TrueType font, WinAnsi encoded, embedded as a subset of Liberation Sans. */
export function addSubsetTrueType(document: PDFDocument, keep: string, fsType = 0): PDFRef {
  const program = new TrueTypeFont(withFsType(liberationSans(), fsType));
  const cmap = program.unicodeCmap();
  const glyphs = Array.from(keep).map((char) => cmap.get(char.codePointAt(0) ?? 0) ?? 0);
  const context = document.context;
  const widths: number[] = [];
  for (let code = 32; code <= 255; code += 1) {
    const name = [...Encodings.WinAnsi.supportedCodePoints].find(
      (point) => Encodings.WinAnsi.encodeUnicodeCodePoint(point).code === code,
    );
    widths.push(name === undefined ? 0 : Math.round(program.advanceWidth(cmap.get(name) ?? 0)));
  }
  const descriptor = context.obj({
    Type: 'FontDescriptor',
    FontName: 'QWERTY+LiberationSans',
    Flags: 32,
    FontBBox: [-200, -220, 1000, 900],
    ItalicAngle: 0,
    Ascent: 905,
    Descent: -212,
    CapHeight: 700,
    StemV: 80,
    FontFile2: context.register(context.flateStream(program.subset(glyphs))),
  });
  return context.register(
    context.obj({
      Type: 'Font',
      Subtype: 'TrueType',
      BaseFont: 'QWERTY+LiberationSans',
      FirstChar: 32,
      LastChar: 255,
      Widths: widths,
      Encoding: 'WinAnsiEncoding',
      FontDescriptor: context.register(descriptor),
    }),
  );
}

/** A Type 0 font with Identity-H and a ToUnicode map, as Zap writes its own fonts. */
export function addCidFont(
  document: PDFDocument,
  text: string,
): { ref: PDFRef; font: EmbeddedTrueType } {
  const font = new EmbeddedTrueType(liberationSans(), 'LiberationSans');
  font.encode(text);
  const ref = document.context.nextRef();
  return { ref, font };
}

function setResources(
  page: PDFPage,
  fonts: Record<string, PDFRef>,
  xObjects: Record<string, PDFRef> = {},
): void {
  const context = page.doc.context;
  page.node.set(PDFName.of('Resources'), context.obj({ Font: fonts, XObject: xObjects }));
}

function setContent(page: PDFPage, content: string, compressed: boolean): void {
  const context = page.doc.context;
  const stream = compressed ? context.flateStream(content) : context.stream(content);
  page.node.set(PDFName.of('Contents'), context.register(stream));
}

export interface QuoteFixture {
  readonly bytes: Uint8Array;
}

/**
 * Two A4 pages. Page 1: a title in Helvetica (not embedded), an amount in the subset font
 * (`Tj`), a kerned `TJ` line, a line in the CID font, and the shared XObject. Page 2: the
 * shared XObject and the word "Lyon" again, as a witness.
 */
export async function quotePdf(
  options: { compressed?: boolean; fsType?: number } = {},
): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  const helvetica = document.context.register(
    document.context.obj({
      Type: 'Font',
      Subtype: 'Type1',
      BaseFont: 'Helvetica',
      Encoding: 'WinAnsiEncoding',
    }),
  );
  const subset = addSubsetTrueType(document, SUBSET_ALPHABET, options.fsType ?? 0);
  const cid = addCidFont(document, 'Ville de Lyon');
  const xObjectFont = { F2: subset };
  const shared = document.context.register(
    document.context.stream(`BT /F2 9 Tf 50 100 Td ${hex(winAnsi('Conditions'))} Tj ET`, {
      Type: 'XObject',
      Subtype: 'Form',
      BBox: [0, 0, 595, 842],
      Resources: { Font: xObjectFont },
    }),
  );
  const page1 = document.addPage([595, 842]);
  const page2 = document.addPage([595, 842]);
  const content1 = [
    'BT /F1 12 Tf 50 750 Td (Devis 2026-114) Tj ET',
    `BT /F2 10.5 Tf 50 700 Td ${hex(winAnsi('Total 1\u00a0200,00\u00a0€'))} Tj ET`,
    `BT /F2 10 Tf 50 680 Td [${hex(winAnsi('Bon'))} -20 ${hex(winAnsi('jour'))} 15 ${hex(winAnsi(' Lyon'))}] TJ ET`,
    `BT 0.2 0.2 0.2 rg /F3 11 Tf 50 660 Td ${hex(cid.font.encode('Ville de Lyon'))} Tj ET`,
    'q /Fx Do Q',
  ].join('\n');
  setContent(page1, content1, options.compressed ?? false);
  setResources(page1, { F1: helvetica, F2: subset, F3: cid.ref }, { Fx: shared });
  setContent(
    page2,
    `/Fx Do\nBT /F2 10 Tf 50 600 Td ${hex(winAnsi('Lyon'))} Tj ET`,
    options.compressed ?? true,
  );
  setResources(page2, { F2: subset }, { Fx: shared });
  cid.font.embed(document.context, cid.ref);
  return document.save({ useObjectStreams: false });
}

/**
 * One page written as Word and browsers often write it: every word in its own `BT … ET` block.
 * Line 1: "Jeanne Dupont" at 50 and, far to the right on the same baseline, "Total" (a column).
 * Line 2: "Lyon" below.
 */
export async function wordPerBlockPdf(): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  const helvetica = document.context.register(
    document.context.obj({
      Type: 'Font',
      Subtype: 'Type1',
      BaseFont: 'Helvetica',
      Encoding: 'WinAnsiEncoding',
    }),
  );
  const page = document.addPage([595, 842]);
  setContent(
    page,
    [
      'BT /F1 12 Tf 50 750 Td (Jeanne) Tj ET',
      'BT /F1 12 Tf 92 750 Td (Dupont) Tj ET',
      'BT /F1 12 Tf 400 750 Td (Total) Tj ET',
      'BT /F1 12 Tf 50 730 Td (Lyon) Tj ET',
    ].join('\n'),
    false,
  );
  setResources(page, { F1: helvetica }, {});
  return document.save({ useObjectStreams: false });
}

/** One page that is only an image, as a scanner makes it. */
export async function scannedPdf(): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  const pixels = new Uint8Array(4 * 4 * 3).fill(200);
  const image = document.context.register(
    document.context.flateStream(pixels, {
      Type: 'XObject',
      Subtype: 'Image',
      Width: 4,
      Height: 4,
      ColorSpace: 'DeviceRGB',
      BitsPerComponent: 8,
    }),
  );
  const page = document.addPage([200, 200]);
  setContent(page, 'q 200 0 0 200 0 0 cm /Im0 Do Q', true);
  page.node.set(PDFName.of('Resources'), document.context.obj({ XObject: { Im0: image } }));
  return document.save();
}

/** A page with a text field, a check box, a radio group and a drop-down. */
export async function formPdf(): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  const page = document.addPage([400, 400]);
  const form = document.getForm();
  const name = form.createTextField('name');
  name.addToPage(page, { x: 50, y: 300, width: 200, height: 24 });
  const agree = form.createCheckBox('agree');
  agree.addToPage(page, { x: 50, y: 260, width: 18, height: 18 });
  const kind = form.createRadioGroup('kind');
  kind.addOptionToPage('paid', page, { x: 50, y: 220, width: 16, height: 16 });
  kind.addOptionToPage('unpaid', page, { x: 100, y: 220, width: 16, height: 16 });
  const days = form.createDropdown('days');
  days.addOptions(['1', '2', '3']);
  days.addToPage(page, { x: 50, y: 180, width: 100, height: 24 });
  return document.save();
}

/**
 * A file whose first revision says "SECRET" and whose incremental update replaces the page
 * content with "Public": the old word is still in the bytes, as in a file saved by a viewer.
 */
export async function incrementalPdf(): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const page = document.addPage([300, 200]);
  const fontKey = page.node.newFontDictionary('F1', font.ref);
  const secret = `BT /${fontKey.decodeText()} 12 Tf 20 100 Td (SECRET) Tj ET`;
  page.node.set(
    PDFName.of('Contents'),
    document.context.obj([document.context.register(document.context.stream(secret))]),
  );
  const first = await document.save({ useObjectStreams: false });
  const reloaded = await PDFDocument.load(first);
  const contents = reloaded.getPage(0).node.Contents();
  const fonts = reloaded.getPage(0).node.Resources()?.lookup(PDFName.of('Font'), PDFDict);
  const fontName = fonts?.keys()[0]?.decodeText() ?? 'F1';
  const reference = contents instanceof PDFArray ? contents.get(0) : undefined;
  const objectNumber = reference instanceof PDFRef ? reference.objectNumber : 0;
  const stream = `BT /${fontName} 12 Tf 20 100 Td (Public) Tj ET`;
  const text = new TextDecoder('latin1').decode(first);
  const startXref = Number(
    /startxref\s+(\d+)/.exec(text.slice(text.lastIndexOf('startxref')))?.[1] ?? 0,
  );
  const size = Number(/\/Size (\d+)/.exec(text)?.[1] ?? 0);
  const root = /\/Root (\d+ \d+ R)/.exec(text)?.[1] ?? '';
  const objectStart = first.length + 1;
  const object = `${String(objectNumber)} 0 obj\n<< /Length ${String(stream.length)} >>\nstream\n${stream}\nendstream\nendobj\n`;
  const xrefStart = objectStart + object.length;
  const update =
    '\n' +
    object +
    `xref\n0 1\n0000000000 65535 f \n${String(objectNumber)} 1\n${String(objectStart).padStart(10, '0')} 00000 n \n` +
    `trailer\n<< /Size ${String(size)} /Root ${root} /Prev ${String(startXref)} >>\nstartxref\n${String(xrefStart)}\n%%EOF\n`;
  const out = new Uint8Array(first.length + update.length);
  out.set(first);
  out.set(encoder.encode(update), first.length);
  return out;
}
