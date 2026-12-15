/** A code point as the Unicode standard writes it: U+00E9, U+1F600. */
export function formatCodePoint(codePoint: number): string {
  return `U+${codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
}

function isSurrogate(codePoint: number): boolean {
  return codePoint >= 0xd800 && codePoint <= 0xdfff;
}

/**
 * The UTF-8 bytes of a code point. A lone surrogate has none of its own: a browser writes the
 * replacement character U+FFFD (EF BF BD) in its place, and so does this.
 */
export function utf8Bytes(codePoint: number): number[] {
  if (codePoint < 0x80) return [codePoint];
  if (codePoint < 0x800) return [0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f)];
  if (isSurrogate(codePoint)) return [0xef, 0xbf, 0xbd];
  if (codePoint < 0x10000) {
    return [0xe0 | (codePoint >> 12), 0x80 | ((codePoint >> 6) & 0x3f), 0x80 | (codePoint & 0x3f)];
  }
  return [
    0xf0 | (codePoint >> 18),
    0x80 | ((codePoint >> 12) & 0x3f),
    0x80 | ((codePoint >> 6) & 0x3f),
    0x80 | (codePoint & 0x3f),
  ];
}

/** How many UTF-8 bytes a code point takes, without building them. */
export function utf8Length(codePoint: number): number {
  if (codePoint < 0x80) return 1;
  if (codePoint < 0x800) return 2;
  return codePoint < 0x10000 ? 3 : 4;
}

/** The UTF-16 code units of a code point: one, or a surrogate pair from U+10000. */
export function utf16Units(codePoint: number): number[] {
  if (codePoint < 0x10000) return [codePoint];
  const offset = codePoint - 0x10000;
  return [0xd800 | (offset >> 10), 0xdc00 | (offset & 0x3ff)];
}

/** General categories, tested one by one (a character belongs to exactly one). */
const CATEGORIES: readonly (readonly [string, RegExp])[] = [
  'Lu',
  'Ll',
  'Lt',
  'Lm',
  'Lo',
  'Mn',
  'Mc',
  'Me',
  'Nd',
  'Nl',
  'No',
  'Pc',
  'Pd',
  'Ps',
  'Pe',
  'Pi',
  'Pf',
  'Po',
  'Sm',
  'Sc',
  'Sk',
  'So',
  'Zs',
  'Zl',
  'Zp',
  'Cc',
  'Cf',
  'Co',
  'Cs',
].map((code) => [code, new RegExp(`^\\p{${code}}$`, 'u')] as const);

/** The general category of a code point: "Lu", "Zs", "Cf"… ("Cn" for one not assigned). */
export function categoryOf(codePoint: number): string {
  if (isSurrogate(codePoint)) return 'Cs';
  const character = String.fromCodePoint(codePoint);
  return CATEGORIES.find(([, pattern]) => pattern.test(character))?.[0] ?? 'Cn';
}
