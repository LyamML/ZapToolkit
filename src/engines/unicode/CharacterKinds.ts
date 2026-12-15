import { formatCodePoint } from './CodePoint';

/**
 * Characters that a text shows as nothing, or as something else than what they are: spaces of
 * every width, line breaks, characters of zero width, controls. The kinds a person looks for
 * when a copied text behaves oddly.
 */
export type CharacterKind =
  | 'space'
  | 'tab'
  | 'lf'
  | 'cr'
  | 'crlf'
  | 'next-line'
  | 'nbsp'
  | 'narrow-nbsp'
  | 'other-space'
  | 'line-separator'
  | 'paragraph-separator'
  | 'zero-width-space'
  | 'zero-width-non-joiner'
  | 'zero-width-joiner'
  | 'word-joiner'
  | 'invisible-math'
  | 'bom'
  | 'soft-hyphen'
  | 'bidi'
  | 'variation-selector'
  | 'tag'
  | 'blank'
  | 'format'
  | 'control';

export interface KindInfo {
  /** The text breaks into a new line here. */
  readonly breaksLine: boolean;
  /** The character prints nothing: « remove the invisible characters » may take it out. */
  readonly invisible: boolean;
}

const LINE_BREAK = { breaksLine: true, invisible: false } as const;
const SPACING = { breaksLine: false, invisible: false } as const;
const HIDDEN = { breaksLine: false, invisible: true } as const;

/** Every kind, in the order a count shows them: what people look for first. */
export const KIND_INFO: Readonly<Record<CharacterKind, KindInfo>> = {
  space: SPACING,
  tab: SPACING,
  lf: LINE_BREAK,
  cr: LINE_BREAK,
  crlf: LINE_BREAK,
  'next-line': LINE_BREAK,
  nbsp: SPACING,
  'narrow-nbsp': SPACING,
  'other-space': SPACING,
  'line-separator': LINE_BREAK,
  'paragraph-separator': LINE_BREAK,
  'zero-width-space': HIDDEN,
  'zero-width-non-joiner': HIDDEN,
  'zero-width-joiner': HIDDEN,
  'word-joiner': HIDDEN,
  'invisible-math': HIDDEN,
  bom: HIDDEN,
  'soft-hyphen': HIDDEN,
  bidi: HIDDEN,
  'variation-selector': HIDDEN,
  tag: HIDDEN,
  blank: HIDDEN,
  format: HIDDEN,
  control: HIDDEN,
};

export const KINDS = Object.keys(KIND_INFO) as readonly CharacterKind[];

/** Prepended-concatenation marks and the like: format characters that do print. */
const PRINTING_FORMATS = new Set([0x600, 0x601, 0x602, 0x603, 0x604, 0x605, 0x6dd, 0x70f]);

/** The kind of a character, or nothing for a character that is just itself. */
export function kindOf(codePoint: number): CharacterKind | undefined {
  switch (codePoint) {
    case 0x20:
      return 'space';
    case 0x09:
      return 'tab';
    case 0x0a:
      return 'lf';
    case 0x0d:
      return 'cr';
    case 0x85:
      return 'next-line';
    case 0xa0:
      return 'nbsp';
    case 0x202f:
      return 'narrow-nbsp';
    case 0x2028:
      return 'line-separator';
    case 0x2029:
      return 'paragraph-separator';
    case 0x200b:
      return 'zero-width-space';
    case 0x200c:
      return 'zero-width-non-joiner';
    case 0x200d:
      return 'zero-width-joiner';
    case 0x2060:
      return 'word-joiner';
    case 0xfeff:
      return 'bom';
    case 0xad:
      return 'soft-hyphen';
    default:
      return rangeKindOf(codePoint);
  }
}

function rangeKindOf(codePoint: number): CharacterKind | undefined {
  if (codePoint < 0x20 || (codePoint >= 0x7f && codePoint <= 0x9f)) return 'control';
  if (codePoint === 0x1680 || (codePoint >= 0x2000 && codePoint <= 0x200a)) return 'other-space';
  if (codePoint === 0x205f || codePoint === 0x3000) return 'other-space';
  if (codePoint === 0x061c || (codePoint >= 0x200e && codePoint <= 0x200f)) return 'bidi';
  if (
    (codePoint >= 0x202a && codePoint <= 0x202e) ||
    (codePoint >= 0x2066 && codePoint <= 0x2069)
  ) {
    return 'bidi';
  }
  if (codePoint >= 0x2061 && codePoint <= 0x2064) return 'invisible-math';
  if (
    (codePoint >= 0xfe00 && codePoint <= 0xfe0f) ||
    (codePoint >= 0xe0100 && codePoint <= 0xe01ef)
  ) {
    return 'variation-selector';
  }
  if (codePoint >= 0xe0000 && codePoint <= 0xe007f) return 'tag';
  if (BLANKS.has(codePoint)) return 'blank';
  // No format character in Latin, Greek, Cyrillic, Hebrew, the CJK blocks, the emoji: no lookup.
  if (codePoint < 0x600 || (codePoint >= 0x3400 && codePoint <= 0xd7ff)) return undefined;
  if (codePoint >= 0x1f000 && codePoint <= 0x1ffff) return undefined;
  if (!PRINTING_FORMATS.has(codePoint) && FORMAT.test(String.fromCodePoint(codePoint))) {
    return 'format';
  }
  return undefined;
}

/** Letters and signs that draw nothing, used to fill a field that refuses an empty text. */
const BLANKS = new Set([0x115f, 0x1160, 0x180e, 0x2800, 0x3164, 0xffa0]);

const FORMAT = /^\p{Cf}$/u;

const BIDI_MARKS: Readonly<Record<number, string>> = {
  0x061c: 'ALM',
  0x200e: 'LRM',
  0x200f: 'RLM',
  0x202a: 'LRE',
  0x202b: 'RLE',
  0x202c: 'PDF',
  0x202d: 'LRO',
  0x202e: 'RLO',
  0x2066: 'LRI',
  0x2067: 'RLI',
  0x2068: 'FSI',
  0x2069: 'PDI',
};

const CONTROL_MARKS = [
  'NUL',
  'SOH',
  'STX',
  'ETX',
  'EOT',
  'ENQ',
  'ACK',
  'BEL',
  'BS',
  'HT',
  'LF',
  'VT',
  'FF',
  'CR',
  'SO',
  'SI',
  'DLE',
  'DC1',
  'DC2',
  'DC3',
  'DC4',
  'NAK',
  'SYN',
  'ETB',
  'CAN',
  'EM',
  'SUB',
  'ESC',
  'FS',
  'GS',
  'RS',
  'US',
];

const FIXED_MARKS: Readonly<Record<number, string>> = {
  0x20: '·',
  0x09: '→',
  0x0a: 'LF',
  0x0d: 'CR',
  0x85: 'NEL',
  0xa0: 'NBSP',
  0x202f: 'NNBSP',
  0x2028: 'LS',
  0x2029: 'PS',
  0x200b: 'ZWSP',
  0x200c: 'ZWNJ',
  0x200d: 'ZWJ',
  0x2060: 'WJ',
  0xfeff: 'BOM',
  0xad: 'SHY',
  0x7f: 'DEL',
};

/**
 * What stands for a character where the text is drawn with its invisible characters shown:
 * a dot for a space, an arrow for a tab, the usual short name (NBSP, ZWSP, RLO…) for the
 * others, and the code point when there is no short name.
 */
export function markOf(codePoint: number): string {
  const fixed = FIXED_MARKS[codePoint] ?? BIDI_MARKS[codePoint];
  if (fixed !== undefined) return fixed;
  if (codePoint < 0x20) return CONTROL_MARKS[codePoint] ?? formatCodePoint(codePoint);
  if (codePoint >= 0xfe00 && codePoint <= 0xfe0f) return `VS${String(codePoint - 0xfe00 + 1)}`;
  if (codePoint >= 0xe0100 && codePoint <= 0xe01ef) {
    return `VS${String(codePoint - 0xe0100 + 17)}`;
  }
  if (codePoint >= 0xe0020 && codePoint < 0xe007f) {
    return `TAG ${String.fromCodePoint(codePoint - 0xe0000)}`;
  }
  return formatCodePoint(codePoint);
}
