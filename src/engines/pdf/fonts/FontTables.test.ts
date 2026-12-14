import { chooseFont, licenceAllowsEditing, refusalOf, zapStyleFor } from './FontChooser';
import type { EncodeResult, FontFacts } from './PdfFont';
import { SimpleEncoding, textOfGlyphName } from './SimpleEncoding';
import { ToUnicodeMap, utf16 } from './ToUnicodeMap';
import { timeLimit } from '../../../test-timing';

const encoder = new TextEncoder();

describe('ToUnicodeMap', () => {
  const cmap = ToUnicodeMap.parse(
    encoder.encode(
      [
        '/CIDInit /ProcSet findresource begin 12 dict begin begincmap',
        '1 begincodespacerange <0000> <FFFF> endcodespacerange',
        '2 beginbfchar <0003> <0020> <0024> <00410042> endbfchar',
        '2 beginbfrange <0010> <0012> <0061> <0020> <0021> [<0058> <0059> <005A>] endbfrange',
        '1 beginbfrange <0030> <0031> endbfrange',
        'endcmap',
      ].join('\n'),
    ),
  );

  it('reads bfchar, bfrange with an increasing destination and bfrange with an array', () => {
    expect(cmap.textOf(0x03)).toBe(' ');
    expect(cmap.textOf(0x24)).toBe('AB');
    expect([0x10, 0x11, 0x12].map((code) => cmap.textOf(code))).toEqual(['a', 'b', 'c']);
    expect(cmap.textOf(0x20)).toBe('X');
    expect(cmap.textOf(0x21)).toBe('Y');
    expect(cmap.textOf(0x22)).toBeUndefined();
    expect(cmap.size).toBe(7);
  });

  it('gives the smallest code of a text back', () => {
    expect(cmap.codeOf('b')).toBe(0x11);
    expect(cmap.codeOf('Z')).toBeUndefined();
  });

  it('measures codes with the code space ranges', () => {
    expect(cmap.codeLength(Uint8Array.from([0, 3]), 0, 1)).toBe(2);
    const empty = ToUnicodeMap.parse(encoder.encode('begincmap endcmap'));
    expect(empty.codeLength(Uint8Array.from([0]), 0, 1)).toBe(1);
    const oneByte = ToUnicodeMap.parse(
      encoder.encode('1 begincodespacerange <20> <7E> endcodespacerange'),
    );
    expect(oneByte.codeLength(Uint8Array.from([0x41, 0x42]), 0, 2)).toBe(1);
    expect(oneByte.codeLength(Uint8Array.from([0x05]), 0, 2)).toBe(2);
  });

  it('caps a huge bfrange so a crafted CMap cannot fill the memory', () => {
    const huge = ToUnicodeMap.parse(
      encoder.encode('1 beginbfrange <00000000> <FFFFFFFF> <0041> endbfrange'),
    );
    expect(huge.size).toBe(0x10001);
  });

  it('caps the codes of all the bfranges together, overlapping ones included', () => {
    const ranges = Array.from({ length: 40 }, () => '<0000> <FFFF> <0041>').join(' ');
    const started = performance.now();
    const map = ToUnicodeMap.parse(encoder.encode(`40 beginbfrange ${ranges} endbfrange`));
    expect(map.size).toBe(0x10000);
    expect(map.textOf(0x0001)).toBe('B');
    expect(performance.now() - started).toBeLessThan(timeLimit(2000));
  });

  it('decodes UTF-16BE, surrogate pairs included', () => {
    expect(utf16(Uint8Array.from([0xd8, 0x3d, 0xde, 0x00]))).toBe('\u{1F600}');
  });
});

describe('SimpleEncoding', () => {
  it('reads WinAnsi, the no-break space included', () => {
    const encoding = new SimpleEncoding('WinAnsiEncoding');
    expect(encoding.textOf(0x41)).toBe('A');
    expect(encoding.textOf(0x80)).toBe('€');
    expect(encoding.textOf(0xa0)).toBe('\u00a0');
    expect(encoding.codeOf('é')).toBe(0xe9);
    expect(encoding.codeOf('東')).toBeUndefined();
  });

  it('applies the differences over the base encoding', () => {
    const encoding = new SimpleEncoding(
      'WinAnsiEncoding',
      new Map([
        [0x41, 'Lslash'],
        [0x42, 'uni0416'],
        [0x43, 'f_i.alt'],
      ]),
    );
    expect(encoding.glyphName(0x41)).toBe('Lslash');
    expect(encoding.textOf(0x41)).toBe('Ł');
    expect(encoding.textOf(0x42)).toBe('Ж');
    expect(encoding.textOf(0x43)).toBeUndefined();
    expect(encoding.codeOf('Ł')).toBe(0x41);
  });

  it('reads the standard encoding and the ASCII half of MacRoman', () => {
    const standard = new SimpleEncoding('StandardEncoding');
    expect(standard.textOf(0x27)).toBe('’');
    expect(standard.textOf(0xae)).toBe('fi');
    expect(standard.textOf(0x41)).toBe('A');
    expect(standard.textOf(0x05)).toBeUndefined();
    const mac = new SimpleEncoding('MacRomanEncoding');
    expect(mac.textOf(0x61)).toBe('a');
    expect(mac.textOf(0x8e)).toBeUndefined();
  });

  it('reads uni and u names, and suffixed names', () => {
    expect(textOfGlyphName('u1F600')).toBe('\u{1F600}');
    expect(textOfGlyphName('a.sc')).toBe('a');
    expect(textOfGlyphName('u110000')).toBeUndefined();
    expect(textOfGlyphName('nothing')).toBeUndefined();
  });
});

const facts: FontFacts = {
  name: 'ABCDEF+Lato-Bold',
  embedded: true,
  subset: true,
  fsType: 0,
  type3: false,
  unsupportedEncoding: false,
  serif: false,
  fixedPitch: false,
  bold: true,
  italic: false,
};
const everything = (): EncodeResult => ({ ok: true, bytes: new Uint8Array(), width: 0 });

describe('FontChooser (spec § 3.1, § 3.2)', () => {
  it('keeps the font of the document when it can write the whole text', () => {
    expect(chooseFont(facts, everything, 'Total')).toEqual({ kind: 'original' });
  });

  it('falls back for the whole text when a glyph is missing', () => {
    const choice = chooseFont(facts, () => ({ ok: false, missing: ['É'] }), 'École');
    expect(choice).toEqual({
      kind: 'zap',
      style: { family: 'sans', bold: true, italic: false },
      reason: 'missing-glyph',
      missing: ['É'],
    });
  });

  it.each([
    [{ embedded: false }, 'not-embedded'],
    [{ fsType: 0x0002 }, 'licence'],
    [{ fsType: 0x0004 }, 'licence'],
    [{ fsType: 0x0200 }, 'licence'],
    [{ type3: true }, 'unsupported'],
    [{ unsupportedEncoding: true }, 'unsupported'],
  ] as const)('refuses %o for %s', (change, reason) => {
    expect(refusalOf({ ...facts, ...change })).toBe(reason);
    expect(chooseFont({ ...facts, ...change }, everything, 'x')).toMatchObject({
      kind: 'zap',
      reason,
    });
  });

  it('allows editable and unknown licences', () => {
    expect(licenceAllowsEditing(undefined)).toBe(true);
    expect(licenceAllowsEditing(0x0008)).toBe(true);
    expect(licenceAllowsEditing(0x0100)).toBe(true);
  });

  it('lets the most permissive usage bit win, and refuses bitmap-only fonts', () => {
    expect(licenceAllowsEditing(0x0002)).toBe(false);
    expect(licenceAllowsEditing(0x0004)).toBe(false);
    expect(licenceAllowsEditing(0x0004 | 0x0008)).toBe(true);
    expect(licenceAllowsEditing(0x0002 | 0x0008)).toBe(true);
    expect(licenceAllowsEditing(0x0008 | 0x0200)).toBe(false);
  });

  it('picks the closest family', () => {
    expect(zapStyleFor({ ...facts, serif: true }).family).toBe('serif');
    expect(zapStyleFor({ ...facts, serif: true, fixedPitch: true }).family).toBe('mono');
  });
});
