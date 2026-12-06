import { Encodings } from '@cantoo/pdf-lib/standard-fonts';

/** Glyph names outside WinAnsi that PDF fonts commonly use, with their text. */
const EXTRA_NAMES: Readonly<Record<string, string>> = {
  fi: 'fi',
  fl: 'fl',
  ff: 'ff',
  ffi: 'ffi',
  ffl: 'ffl',
  dotlessi: 'ı',
  Lslash: 'Ł',
  lslash: 'ł',
  fraction: '⁄',
  hungarumlaut: '˝',
  ogonek: '˛',
  caron: 'ˇ',
  breve: '˘',
  dotaccent: '˙',
  ring: '˚',
  minus: '−',
  nbspace: '\u00a0',
  space: ' ',
};

/** Standard Latin encoding of Type 1 fonts, where it differs from ASCII (ISO 32000-1, annex D). */
const STANDARD_HIGH: Readonly<Record<number, string>> = {
  0x27: 'quoteright',
  0x60: 'quoteleft',
  0xa1: 'exclamdown',
  0xa2: 'cent',
  0xa3: 'sterling',
  0xa4: 'fraction',
  0xa5: 'yen',
  0xa6: 'florin',
  0xa7: 'section',
  0xa8: 'currency',
  0xa9: 'quotesingle',
  0xaa: 'quotedblleft',
  0xab: 'guillemotleft',
  0xac: 'guilsinglleft',
  0xad: 'guilsinglright',
  0xae: 'fi',
  0xaf: 'fl',
  0xb1: 'endash',
  0xb2: 'dagger',
  0xb3: 'daggerdbl',
  0xb4: 'periodcentered',
  0xb6: 'paragraph',
  0xb7: 'bullet',
  0xb8: 'quotesinglbase',
  0xb9: 'quotedblbase',
  0xba: 'quotedblright',
  0xbb: 'guillemotright',
  0xbc: 'ellipsis',
  0xbd: 'perthousand',
  0xbf: 'questiondown',
  0xc1: 'grave',
  0xc2: 'acute',
  0xc3: 'circumflex',
  0xc4: 'tilde',
  0xc5: 'macron',
  0xc6: 'breve',
  0xc7: 'dotaccent',
  0xc8: 'dieresis',
  0xca: 'ring',
  0xcb: 'cedilla',
  0xcd: 'hungarumlaut',
  0xce: 'ogonek',
  0xcf: 'caron',
  0xd0: 'emdash',
  0xe1: 'AE',
  0xe3: 'ordfeminine',
  0xe8: 'Lslash',
  0xe9: 'Oslash',
  0xea: 'OE',
  0xeb: 'ordmasculine',
  0xf1: 'ae',
  0xf5: 'dotlessi',
  0xf8: 'lslash',
  0xf9: 'oslash',
  0xfa: 'oe',
  0xfb: 'germandbls',
};

interface Tables {
  /** WinAnsi code to glyph name. */
  readonly winAnsi: ReadonlyMap<number, string>;
  /** WinAnsi code to its text (0xA0 is a no-break space, though its glyph is named `space`). */
  readonly winAnsiText: ReadonlyMap<number, string>;
  readonly names: ReadonlyMap<string, string>;
}

let cached: Tables | undefined;

function tables(): Tables {
  if (cached === undefined) {
    const codes = new Map<number, string>();
    const texts = new Map<number, string>();
    const names = new Map<string, string>(Object.entries(EXTRA_NAMES));
    for (const codePoint of Encodings.WinAnsi.supportedCodePoints) {
      const { code, name } = Encodings.WinAnsi.encodeUnicodeCodePoint(codePoint);
      if (!codes.has(code)) {
        codes.set(code, name);
        texts.set(code, String.fromCodePoint(codePoint));
      }
      if (!names.has(name)) {
        names.set(name, String.fromCodePoint(codePoint));
      }
    }
    cached = { winAnsi: codes, winAnsiText: texts, names };
  }
  return cached;
}

/** The text of a glyph name: Adobe names, `uniXXXX` and `uXXXX[XX]`. */
export function textOfGlyphName(glyphName: string): string | undefined {
  const known = tables().names.get(glyphName);
  if (known !== undefined) {
    return known;
  }
  const base = glyphName.split('.')[0] ?? glyphName;
  if (base !== glyphName) {
    return textOfGlyphName(base);
  }
  const uni = /^uni([0-9A-F]{4})$/.exec(glyphName);
  const u = /^u([0-9A-F]{4,6})$/.exec(glyphName);
  const hex = uni?.[1] ?? u?.[1];
  if (hex !== undefined) {
    const codePoint = Number.parseInt(hex, 16);
    return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : undefined;
  }
  return undefined;
}

export type BaseEncodingName = 'WinAnsiEncoding' | 'MacRomanEncoding' | 'StandardEncoding';

function baseName(encoding: BaseEncodingName, code: number): string | undefined {
  if (encoding === 'WinAnsiEncoding') {
    return tables().winAnsi.get(code);
  }
  if (encoding === 'StandardEncoding') {
    const special = STANDARD_HIGH[code];
    if (special !== undefined) {
      return special;
    }
    return code >= 0x20 && code < 0x7f ? tables().winAnsi.get(code) : undefined;
  }
  // MacRoman: only its ASCII half is read; above it, the ToUnicode map must say.
  return code >= 0x20 && code < 0x7f ? tables().winAnsi.get(code) : undefined;
}

/**
 * The encoding of a simple (one-byte) font: a base encoding plus the `Differences` array
 * (ISO 32000-1, § 9.6.6). Gives the glyph name and the text of each code, and back.
 */
export class SimpleEncoding {
  constructor(
    private readonly base: BaseEncodingName,
    private readonly differences: ReadonlyMap<number, string> = new Map(),
  ) {}

  /** The code is given a glyph by the `Differences` array of the PDF itself. */
  hasDifference(code: number): boolean {
    return this.differences.has(code);
  }

  glyphName(code: number): string | undefined {
    return this.differences.get(code) ?? baseName(this.base, code);
  }

  textOf(code: number): string | undefined {
    if (this.base === 'WinAnsiEncoding' && !this.differences.has(code)) {
      return tables().winAnsiText.get(code);
    }
    const glyph = this.glyphName(code);
    return glyph === undefined ? undefined : textOfGlyphName(glyph);
  }

  /** The smallest code that writes `text`, if the encoding has one. */
  codeOf(text: string): number | undefined {
    for (let code = 0; code < 256; code += 1) {
      if (this.textOf(code) === text) {
        return code;
      }
    }
    return undefined;
  }
}
