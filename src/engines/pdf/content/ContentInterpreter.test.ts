import type { DecodedCode } from '../fonts/PdfFont';
import {
  ContentInterpreter,
  MAX_DEPTH,
  type ContentResources,
  type GlyphDecoder,
  type XObjectEntry,
} from './ContentInterpreter';
import { ContentTokenizer } from './ContentTokenizer';

/** One byte per code, 500 thousandths wide; a space is a word space. */
const font: GlyphDecoder = {
  key: 'font',
  ascent: 800,
  descent: -200,
  decode(bytes: Uint8Array): DecodedCode[] {
    return [...bytes].map((code, index) => ({
      code,
      start: index,
      end: index + 1,
      width: 500,
      text: String.fromCharCode(code),
      wordSpace: code === 0x20,
    }));
  },
};

function parse(source: string): ReturnType<typeof ContentTokenizer.parse> {
  return ContentTokenizer.parse(new TextEncoder().encode(source));
}

function resources(xObjects: Record<string, XObjectEntry> = {}): ContentResources {
  return { font: (name) => (name === 'F1' ? font : undefined), xObject: (name) => xObjects[name] };
}

function scan(
  source: string,
  xObjects: Record<string, XObjectEntry> = {},
): ReturnType<typeof ContentInterpreter.scan> {
  return ContentInterpreter.scan(parse(source), resources(xObjects));
}

describe('ContentInterpreter', () => {
  it('applies character, word spacing and horizontal scaling to the advance', () => {
    const { glyphs } = scan('BT /F1 10 Tf 2 Tc 3 Tw 50 Tz 0 0 Td (a b) Tj ET');
    // a: (5 + 2) × 0.5; space: (5 + 2 + 3) × 0.5.
    expect(glyphs.map((glyph) => glyph.origin.x)).toEqual([0, 3.5, 8.5]);
  });

  it('moves lines with TD, T*, quote and double quote', () => {
    const { glyphs } = scan('BT /F1 10 Tf 0 100 TD (a) Tj 0 -12 TD T* (b) Tj (c) \' 1 2 (d) " ET');
    expect(glyphs.map((glyph) => [glyph.text, glyph.origin.y])).toEqual([
      ['a', 100],
      ['b', 76],
      ['c', 64],
      ['d', 52],
    ]);
    expect(glyphs[3]?.op).toBe(8);
  });

  it('uses the leading of TL and the rise of Ts', () => {
    const { glyphs } = scan('BT /F1 10 Tf 14 TL 5 Ts 0 50 Td T* (a) Tj ET');
    expect(glyphs[0]?.origin.y).toBe(41);
  });

  it('reads the fill colour in grey, RGB, CMYK and after a colour space change', () => {
    const { glyphs } = scan(
      'BT /F1 10 Tf 0.5 g (a) Tj 1 0 0 rg (b) Tj 0 0 0 1 k (c) Tj /Cs1 cs (d) Tj 0 1 0 sc (e) Tj 0.2 scn (f) Tj ET',
    );
    expect(glyphs.map((glyph) => glyph.fill)).toEqual([
      [0.5, 0.5, 0.5],
      [1, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [0.2, 0.2, 0.2],
    ]);
  });

  it('marks invisible text, as OCR layers write it', () => {
    const { glyphs } = scan('BT /F1 10 Tf 3 Tr (a) Tj 7 Tr (b) Tj 0 Tr (c) Tj ET');
    expect(glyphs.map((glyph) => glyph.invisible)).toEqual([true, true, false]);
  });

  it('gives the angle and size of rotated, scaled text', () => {
    const { glyphs } = scan(
      'q 0 2 -2 0 100 100 cm BT /F1 10 Tf (a) Tj ET Q BT /F1 10 Tf (b) Tj ET',
    );
    expect(glyphs[0]?.angle).toBeCloseTo(Math.PI / 2);
    expect(glyphs[0]?.size).toBeCloseTo(20);
    expect(glyphs[1]?.angle).toBe(0);
    expect(glyphs[1]?.size).toBe(10);
  });

  it('skips text in an unknown font and ignores unknown XObjects', () => {
    expect(scan('BT /F9 10 Tf (a) Tj ET /Nope Do 5 Do').glyphs).toEqual([]);
  });

  it('records images, inline ones included', () => {
    const { images } = scan(
      'q 50 0 0 20 10 10 cm /Im Do Q q 4 0 0 4 0 0 cm BI /W 1 /H 1 /CS /G /BPC 8 ID \u0000 EI Q',
      {
        Im: { kind: 'image', key: 'im' },
      },
    );
    expect(images.map((image) => [image.name, image.box])).toEqual([
      ['Im', { x0: 10, y0: 10, x1: 60, y1: 30 }],
      [undefined, { x0: 0, y0: 0, x1: 4, y1: 4 }],
    ]);
  });

  it('reads nested forms with their matrix and stream path', () => {
    const inner: XObjectEntry = {
      kind: 'form',
      key: 'inner',
      operations: parse('BT /F1 10 Tf (i) Tj ET'),
      matrix: [1, 0, 0, 1, 5, 0],
      resources: resources(),
    };
    const outer: XObjectEntry = {
      kind: 'form',
      key: 'outer',
      operations: parse('/In Do'),
      matrix: [1, 0, 0, 1, 0, 7],
      resources: resources({ In: inner }),
    };
    const result = scan('/Out Do', { Out: outer });
    expect(result.glyphs[0]?.stream).toBe('Out@0/In@0');
    expect(result.glyphs[0]?.origin).toEqual({ x: 5, y: 7 });
    expect([...result.streams.keys()]).toEqual(['', 'Out@0', 'Out@0/In@0']);
    expect(result.truncated).toBe(false);
  });

  it('stops at a form that draws itself, and below the depth limit', () => {
    const self: { entry?: XObjectEntry } = {};
    const loop: XObjectEntry = {
      kind: 'form',
      key: 'loop',
      operations: parse('/L Do'),
      matrix: [1, 0, 0, 1, 0, 0],
      resources: { font: () => undefined, xObject: () => self.entry },
    };
    self.entry = loop;
    expect(scan('/L Do', { L: loop }).truncated).toBe(true);

    let deep: XObjectEntry = {
      kind: 'form',
      key: 'leaf',
      operations: [],
      matrix: [1, 0, 0, 1, 0, 0],
      resources: resources(),
    };
    for (let level = 0; level < MAX_DEPTH + 1; level += 1) {
      deep = {
        kind: 'form',
        key: `level${String(level)}`,
        operations: parse('/D Do'),
        matrix: [1, 0, 0, 1, 0, 0],
        resources: resources({ D: deep }),
      };
    }
    expect(scan('/D Do', { D: deep }).truncated).toBe(true);
  });
});
