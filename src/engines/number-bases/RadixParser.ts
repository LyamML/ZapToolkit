import { assertBase, digitValue } from './Radix';

/** Why a text is not a number. `index` counts characters of the text given, from 0. */
export type ParseError =
  | {
      readonly code: 'invalid-digit';
      readonly char: string;
      readonly index: number;
      /** The base the digit was read in: the one asked, or the one a prefix chose. */
      readonly base: number;
    }
  /** A point or a comma: the tool works on whole numbers. */
  | { readonly code: 'fraction'; readonly char: string; readonly index: number }
  /** Nothing but a sign, a prefix or separators. */
  | { readonly code: 'no-digits' }
  | { readonly code: 'too-long'; readonly max: number };

export type ParseResult =
  | {
      readonly ok: true;
      readonly value: bigint;
      /** The base the digits were read in: the one asked, or the one a prefix chose. */
      readonly base: number;
    }
  | { readonly ok: false; readonly error: ParseError };

/** Digits one number may have: its conversion stays instant as it is typed. */
export const MAX_DIGITS = 20_000;

const PREFIX_BASES: Readonly<Record<string, number>> = { x: 16, o: 8, b: 2 };
const NEGATIVE_SIGNS = new Set(['-', '\u2212']);
const NATIVE_PREFIXES: Readonly<Record<number, string>> = { 2: '0b', 8: '0o', 16: '0x' };

interface Token {
  readonly char: string;
  readonly index: number;
}

/** Characters that separate digits for the eye only: underscores and every kind of space. */
function isSeparator(char: string): boolean {
  return char === '_' || /^\s$/u.test(char);
}

/** The characters of a text that count, with their place in it. */
function tokensOf(text: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  for (const char of text) {
    if (!isSeparator(char)) tokens.push({ char, index });
    index += char.length;
  }
  return tokens;
}

/**
 * Reads whole numbers written in one base, as people type or paste them: an optional sign,
 * an optional `0x`, `0b` or `0o` prefix, digits in either case, and underscores or spaces
 * between them. A prefix other than the base's own is followed when its letter is not a
 * digit of the base: `0xFF` typed as a decimal number is 255.
 */
export class RadixParser {
  readonly base: number;

  constructor(base: number) {
    this.base = assertBase(base);
  }

  parse(text: string): ParseResult {
    const tokens = tokensOf(text);
    let at = 0;
    let negative = false;
    const first = tokens[0];
    if (first !== undefined && (first.char === '+' || NEGATIVE_SIGNS.has(first.char))) {
      negative = first.char !== '+';
      at = 1;
    }

    let base = this.base;
    const zero = tokens[at];
    const letter = tokens[at + 1]?.char.toLowerCase();
    if (zero?.char === '0' && letter !== undefined && letter in PREFIX_BASES) {
      const prefixBase = PREFIX_BASES[letter];
      if (prefixBase !== undefined && (digitValue(letter) ?? Infinity) >= this.base) {
        base = prefixBase;
        at += 2;
      }
    }

    const digits = tokens.slice(at);
    if (digits.length === 0) return { ok: false, error: { code: 'no-digits' } };
    if (digits.length > MAX_DIGITS)
      return { ok: false, error: { code: 'too-long', max: MAX_DIGITS } };

    for (const { char, index } of digits) {
      if ((digitValue(char) ?? Infinity) >= base) {
        const error: ParseError =
          char === '.' || char === ',' || char === '\u066b'
            ? { code: 'fraction', char, index }
            : { code: 'invalid-digit', char, index, base };
        return { ok: false, error };
      }
    }

    const value = valueOfDigits(digits.map((token) => token.char).join(''), base);
    return { ok: true, value: negative ? -value : value, base };
  }
}

/** The number a string of valid digits writes. */
function valueOfDigits(digits: string, base: number): bigint {
  const prefix = NATIVE_PREFIXES[base];
  if (prefix !== undefined) return BigInt(prefix + digits);
  if (base === 10) return BigInt(digits);
  // Other bases, a few digits at a time: one big multiplication per chunk, not per digit.
  const chunk = Math.max(1, Math.floor(Math.log(Number.MAX_SAFE_INTEGER) / Math.log(base)));
  const bigBase = BigInt(base);
  let value = 0n;
  for (let start = 0; start < digits.length; start += chunk) {
    const piece = digits.slice(start, start + chunk);
    value = value * bigBase ** BigInt(piece.length) + BigInt(Number.parseInt(piece, base));
  }
  return value;
}
