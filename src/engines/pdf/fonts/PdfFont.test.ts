import type { PDFDict } from '@cantoo/pdf-lib';
import { PDFDocument, PDFName, type PDFContext } from '@cantoo/pdf-lib';

import { PdfFont } from './PdfFont';
import { cffProgram, liberationSans } from './testing';

const TO_UNICODE = [
  '1 begincodespacerange <0000> <FFFF> endcodespacerange',
  '3 beginbfchar <0001> <0041> <0002> <0042> <0003> <0020> endbfchar',
].join('\n');

async function contextOf(): Promise<PDFContext> {
  return (await PDFDocument.create()).context;
}

function fontOf(context: PDFContext, entries: Record<string, unknown>): PdfFont {
  const dict = context.obj({ Type: 'Font', ...entries } as never) as unknown as PDFDict;
  return new PdfFont(context, dict, context.register(dict));
}

describe('PdfFont', () => {
  it('reads a standard font that is not embedded, by its alias', async () => {
    const context = await contextOf();
    const font = fontOf(context, { Subtype: 'TrueType', BaseFont: 'Arial,Bold' });
    expect(font.facts).toMatchObject({
      name: 'Arial,Bold',
      embedded: false,
      subset: false,
      bold: true,
      type3: false,
    });
    expect(
      font
        .decode(Uint8Array.from([0x41, 0x20]))
        .map((code) => [code.text, code.width, code.wordSpace]),
    ).toEqual([
      ['A', 722, false],
      [' ', 278, true],
    ]);
    expect(font.ascent).toBeGreaterThan(600);
    expect(font.encode('A A')).toEqual({
      ok: true,
      bytes: Uint8Array.from([0x41, 0x20, 0x41]),
      width: 1722,
    });
    expect(font.key).toMatch(/ R$/);
  });

  it('applies the differences of its encoding', async () => {
    const context = await contextOf();
    const font = fontOf(context, {
      Subtype: 'Type1',
      BaseFont: 'Times-Roman',
      Encoding: {
        Type: 'Encoding',
        BaseEncoding: 'WinAnsiEncoding',
        Differences: [65, 'Lslash', 'eacute'],
      },
    });
    expect(font.textOf(65)).toBe('Ł');
    expect(font.textOf(66)).toBe('é');
    expect(font.textOf(67)).toBe('C');
    expect(font.facts.serif).toBe(true);
    expect(font.encode('é')).toMatchObject({ ok: true, bytes: Uint8Array.from([66]) });
  });

  it('uses the Widths array, then MissingWidth, and refuses codes without width', async () => {
    const context = await contextOf();
    const font = fontOf(context, {
      Subtype: 'Type1',
      BaseFont: 'Custom',
      FirstChar: 65,
      Widths: [600, 0],
      Encoding: 'WinAnsiEncoding',
      FontDescriptor: {
        Type: 'FontDescriptor',
        Flags: 1 | 64,
        MissingWidth: 0,
        Ascent: 0,
        Descent: 5,
      },
    });
    expect(font.widthOf(65)).toBe(600);
    expect(font.widthOf(90)).toBe(0);
    expect(font.encode('AB')).toEqual({ ok: false, missing: ['B'] });
    expect(font.facts).toMatchObject({ fixedPitch: true, italic: true, embedded: false });
    expect([font.ascent, font.descent]).toEqual([800, -200]);
  });

  it('scales Type 3 widths with the font matrix', async () => {
    const context = await contextOf();
    const font = fontOf(context, {
      Subtype: 'Type3',
      FontMatrix: [0.01, 0, 0, 0.01, 0, 0],
      FirstChar: 1,
      Widths: [50],
    });
    expect(font.widthOf(1)).toBe(500);
    expect(font.facts.type3).toBe(true);
    expect(font.facts.name).toBe('Unnamed font');
  });

  it('reads a Type 0 font: both W forms, DW, ToUnicode', async () => {
    const context = await contextOf();
    const toUnicode = context.register(context.stream(TO_UNICODE));
    const font = fontOf(context, {
      Subtype: 'Type0',
      BaseFont: 'ABCDEF+Noto-Bold',
      Encoding: 'Identity-H',
      ToUnicode: toUnicode,
      DescendantFonts: [
        { Type: 'Font', Subtype: 'CIDFontType2', DW: 700, W: [1, [610, 620], 3, 3, 250] },
      ],
    });
    expect(font.facts).toMatchObject({
      name: 'Noto-Bold',
      subset: true,
      bold: true,
      unsupportedEncoding: false,
    });
    const codes = font.decode(Uint8Array.from([0, 1, 0, 2, 0, 3, 0, 9]));
    expect(codes.map((code) => [code.code, code.text, code.width])).toEqual([
      [1, 'A', 610],
      [2, 'B', 620],
      [3, ' ', 250],
      [9, '', 700],
    ]);
    expect(font.encode('BA')).toEqual({
      ok: true,
      bytes: Uint8Array.from([0, 2, 0, 1]),
      width: 1230,
    });
    expect(font.encode('C')).toEqual({ ok: false, missing: ['C'] });
  });

  it('cannot write back a Type 0 font with another CMap', async () => {
    const context = await contextOf();
    const font = fontOf(context, {
      Subtype: 'Type0',
      BaseFont: 'Song',
      Encoding: 'UniGB-UCS2-H',
      ToUnicode: context.register(context.stream(TO_UNICODE)),
      DescendantFonts: [{ Type: 'Font', Subtype: 'CIDFontType0' }],
    });
    expect(font.facts.unsupportedEncoding).toBe(true);
    expect(font.encode('A')).toEqual({ ok: false, missing: ['A'] });
  });

  it('checks the glyphs of an embedded TrueType program, symbolic or not', async () => {
    const context = await contextOf();
    const program = context.register(context.flateStream(liberationSans(false)));
    const descriptor = (flags: number): Record<string, unknown> => ({
      Type: 'FontDescriptor',
      Flags: flags,
      FontFile2: program,
      Ascent: 905,
      Descent: -212,
    });
    const plain = fontOf(context, {
      Subtype: 'TrueType',
      BaseFont: 'Liberation',
      FirstChar: 32,
      Widths: new Array<number>(224).fill(500),
      Encoding: 'WinAnsiEncoding',
      FontDescriptor: descriptor(32),
    });
    expect(plain.facts.embedded).toBe(true);
    expect(plain.facts.fsType).toBe(0);
    expect(plain.encode('Aé €')).toMatchObject({ ok: true });
    const symbolic = fontOf(context, {
      Subtype: 'TrueType',
      BaseFont: 'Liberation',
      FirstChar: 32,
      Widths: new Array<number>(224).fill(500),
      FontDescriptor: descriptor(4),
    });
    expect(symbolic.encode('A')).toMatchObject({ ok: true });
  });

  it('reads CIDToGIDMap and refuses codes it maps to no glyph', async () => {
    const context = await contextOf();
    const program = context.register(context.flateStream(liberationSans(false)));
    const toUnicode = context.register(context.stream(TO_UNICODE));
    // CID 1 → glyph 36 ('A' in Liberation), CID 2 → glyph 0.
    const map = context.register(context.flateStream(Uint8Array.from([0, 0, 0, 36, 0, 0])));
    const font = fontOf(context, {
      Subtype: 'Type0',
      BaseFont: 'Liberation',
      Encoding: 'Identity-H',
      ToUnicode: toUnicode,
      DescendantFonts: [
        {
          Type: 'Font',
          Subtype: 'CIDFontType2',
          CIDToGIDMap: map,
          FontDescriptor: { Type: 'FontDescriptor', Flags: 32, FontFile2: program },
        },
      ],
    });
    expect(font.encode('A')).toMatchObject({ ok: true });
    expect(font.encode('B')).toEqual({ ok: false, missing: ['B'] });
    expect(font.encode(' ')).toEqual({ ok: false, missing: [' '] });
  });

  it('survives a broken ToUnicode map and a broken font program', async () => {
    const context = await contextOf();
    const font = fontOf(context, {
      Subtype: 'TrueType',
      BaseFont: 'Broken',
      ToUnicode: context.register(context.stream('begincmap [ endcmap')),
      FontDescriptor: {
        Type: 'FontDescriptor',
        Flags: 32,
        FontFile2: context.register(context.stream('not a font')),
      },
    });
    expect(font.facts.embedded).toBe(true);
    expect(font.facts.fsType).toBeUndefined();
    expect(font.textOf(65)).toBe('A');
  });

  it('uses an inline key when the dictionary has no reference', async () => {
    const context = await contextOf();
    const font = new PdfFont(
      context,
      context.obj({ Subtype: 'Type1', BaseFont: 'Courier' }),
      undefined,
    );
    expect(font.key).toBe('inline:Courier');
    expect(font.facts.fixedPitch).toBe(true);
    expect(font.dict.get(PDFName.of('BaseFont'))).toBeDefined();
  });

  it('only trusts the codes the PDF names when Zap cannot read the program (review J)', async () => {
    const context = await contextOf();
    const program = context.register(
      context.stream('not a real Type 1 program', { Length1: 10, Length2: 0, Length3: 0 }),
    );
    const font = fontOf(context, {
      Subtype: 'Type1',
      BaseFont: 'ABCDEF+CMR10',
      FirstChar: 32,
      LastChar: 126,
      Widths: new Array<number>(95).fill(500),
      Encoding: { Type: 'Encoding', Differences: [97, 'a', 'b'] },
      FontDescriptor: context.register(
        context.obj({ Type: 'FontDescriptor', Flags: 34, FontFile: program }),
      ),
    });
    expect(font.encode('Zebra!')).toEqual({ ok: false, missing: ['Z', 'e', 'r', '!'] });
    expect(font.encode('ab')).toMatchObject({ ok: true });
  });

  it('checks the glyph names of an embedded CFF program', async () => {
    const context = await contextOf();
    // .notdef, A, B, eacute (SIDs 34, 35, 207).
    const cff = cffProgram({ charset: [0, 0, 34, 0, 35, 0, 207], glyphs: 4 });
    const font = fontOf(context, {
      Subtype: 'Type1',
      BaseFont: 'ABCDEF+Serif',
      FirstChar: 32,
      Widths: new Array<number>(224).fill(500),
      Encoding: 'WinAnsiEncoding',
      FontDescriptor: context.register(
        context.obj({
          Type: 'FontDescriptor',
          Flags: 34,
          FontFile3: context.register(context.flateStream(cff, { Subtype: 'Type1C' })),
        }),
      ),
    });
    expect(font.facts.embedded).toBe(true);
    expect(font.encode('ABé')).toMatchObject({ ok: true });
    expect(font.encode('C')).toEqual({ ok: false, missing: ['C'] });
    // WinAnsi 0x81 has no glyph name: nothing to write it with.
    expect(font.encode('')).toMatchObject({ ok: false });
  });

  it('writes only the characters a ToUnicode map lists, never a guess from the encoding', async () => {
    const context = await contextOf();
    const font = fontOf(context, {
      Subtype: 'Type1',
      BaseFont: 'Helvetica',
      Encoding: 'WinAnsiEncoding',
      ToUnicode: context.register(
        context.stream(
          '1 begincodespacerange <00> <FF> endcodespacerange 1 beginbfchar <41> <0041> endbfchar',
        ),
      ),
    });
    expect(font.encode('A')).toMatchObject({ ok: true, bytes: Uint8Array.from([0x41]) });
    expect(font.encode('B')).toEqual({ ok: false, missing: ['B'] });
  });

  it('measures a simple font without Widths by its program, and flags vertical writing', async () => {
    const context = await contextOf();
    const program = context.register(context.flateStream(liberationSans(false)));
    const font = fontOf(context, {
      Subtype: 'TrueType',
      BaseFont: 'Liberation',
      Encoding: 'WinAnsiEncoding',
      FontDescriptor: { Type: 'FontDescriptor', Flags: 32, FontFile2: program },
    });
    const [space, letter] = font.decode(Uint8Array.from([0x20, 0x41]));
    expect(space?.width).toBeCloseTo(278, -1);
    expect(letter?.width).toBeCloseTo(667, -1);
    expect(font.vertical).toBe(false);
    const vertical = fontOf(context, {
      Subtype: 'Type0',
      BaseFont: 'Mincho',
      Encoding: 'Identity-V',
      DescendantFonts: [{ Type: 'Font', Subtype: 'CIDFontType2', DW: 1000 }],
    });
    expect(vertical.vertical).toBe(true);
  });

  it('reads a huge W range up to its cap, without hanging', async () => {
    const context = await contextOf();
    const font = fontOf(context, {
      Subtype: 'Type0',
      BaseFont: 'Huge',
      Encoding: 'Identity-H',
      DescendantFonts: [{ Type: 'Font', Subtype: 'CIDFontType2', W: [0, 0xffffff, 500] }],
    });
    expect(font.decode(Uint8Array.from([0, 5]))[0]?.width).toBe(500);
    expect(font.decode(Uint8Array.from([0xff, 0xff]))[0]?.width).toBe(500);
  });
});
