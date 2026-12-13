/** How the number was written, so the page can show what it read when there is a doubt. */
export interface Notation {
  /** A thousands separator was used (`1 234`, `1.234,5`). */
  readonly grouped: boolean;
  /** The decimal sign typed, if any. */
  readonly decimal: ',' | '.' | undefined;
  /** `1,234` or `1.234`: a decimal sign that could be read as a thousands separator. */
  readonly ambiguous: boolean;
}

export type ReadError = 'empty' | 'not-a-number' | 'too-large' | 'too-small';

export type ReadResult =
  | { readonly ok: true; readonly value: number; readonly notation: Notation }
  | { readonly ok: false; readonly error: ReadError };

/** The longest text read (spec 2.3, E2): the field stops there. */
export const MAX_INPUT_LENGTH = 64;

/**
 * Spaces of every kind and apostrophes: between two digits they group thousands, like a
 * repeated `,` or `.`; anywhere else they are skipped.
 */
const SPACES = new Set([' ', '\t', '\u00a0', '\u2007', '\u2009', '\u202f', "'", '\u2019']);
/** Stands for a space between two digits once the text is compacted; never typed itself. */
const SPACE_GROUP = '_';
const SIGNS = new Set(['+', '-', '\u2212']);
const TIMES = new Set(['×', 'x', 'X', '*']);
const SUPERSCRIPT_DIGITS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const SUPERSCRIPT_MINUS = '⁻';
const SUPERSCRIPT_PLUS = '⁺';

const NOT_A_NUMBER: ReadResult = { ok: false, error: 'not-a-number' };

function isDigit(char: string | undefined): boolean {
  return char !== undefined && char >= '0' && char <= '9';
}

/** A character of the digits of a number: a digit, a decimal or a thousands separator. */
function isBodyChar(char: string): boolean {
  return isDigit(char) || char === ',' || char === '.' || char === SPACE_GROUP;
}

function allDigits(text: string): boolean {
  for (const char of text) if (!isDigit(char)) return false;
  return true;
}

function count(text: string, char: string): number {
  let found = 0;
  for (const each of text) if (each === char) found += 1;
  return found;
}

/** The text without its spaces; a run of spaces between two digits becomes `SPACE_GROUP`. */
function compact(text: string): string {
  let kept = '';
  let pending = false;
  for (const char of text) {
    if (SPACES.has(char)) {
      pending = pending || isDigit(kept.at(-1));
      continue;
    }
    if (pending && isDigit(char)) kept += SPACE_GROUP;
    pending = false;
    kept += char;
  }
  return kept;
}

/**
 * Reads the exponent after the digits: `e-9`, `E26`, `× 10²⁶` or `× 10^26`. Gives the
 * exponent as text (`-9`), `''` when there is none, or nothing when it is malformed.
 */
function exponentOf(rest: string): string | undefined {
  if (rest === '') return '';
  const head = rest.charAt(0);
  if (head === 'e' || head === 'E') return signedDigits(rest.slice(1));
  if (!TIMES.has(head) || !rest.startsWith('10', 1)) return undefined;
  const power = rest.slice(3);
  if (power.startsWith('^')) return signedDigits(power.slice(1));
  let sign = '';
  let digits = power;
  if (digits.startsWith(SUPERSCRIPT_MINUS)) sign = '-';
  if (digits.startsWith(SUPERSCRIPT_MINUS) || digits.startsWith(SUPERSCRIPT_PLUS)) {
    digits = digits.slice(1);
  }
  if (digits === '') return undefined;
  let plain = '';
  for (const char of digits) {
    const digit = SUPERSCRIPT_DIGITS.indexOf(char);
    if (digit === -1) return undefined;
    plain += String(digit);
  }
  return sign + plain;
}

function signedDigits(text: string): string | undefined {
  const sign = SIGNS.has(text.charAt(0)) ? text.charAt(0) : '';
  const digits = text.slice(sign.length);
  if (digits === '' || !allDigits(digits)) return undefined;
  return (sign === '+' ? '' : sign === '' ? '' : '-') + digits;
}

/** The digits before and after the decimal sign, thousands separators checked and removed. */
function splitDigits(body: string):
  | {
      readonly whole: string;
      readonly fraction: string;
      readonly decimal: ',' | '.' | undefined;
      readonly grouped: boolean;
    }
  | undefined {
  const commas = count(body, ',');
  const dots = count(body, '.');
  let decimal: ',' | '.' | undefined;
  let group: ',' | '.' | undefined;
  if (commas > 0 && dots > 0) {
    decimal = body.lastIndexOf(',') > body.lastIndexOf('.') ? ',' : '.';
    group = decimal === ',' ? '.' : ',';
    if (count(body, decimal) > 1) return undefined;
  } else if (commas === 1) decimal = ',';
  else if (dots === 1) decimal = '.';
  else if (commas > 1) group = ',';
  else if (dots > 1) group = '.';

  const cut = decimal === undefined ? body.length : body.indexOf(decimal);
  let whole = body.slice(0, cut);
  const fraction = decimal === undefined ? '' : body.slice(cut + 1);
  const grouped = group !== undefined || whole.includes(SPACE_GROUP);
  if (grouped) {
    const groups = splitGroups(whole, group);
    // Every group after the first has 3 digits, and a first group of 0 groups nothing.
    const [first = ''] = groups;
    if (
      first === '' ||
      first.startsWith('0') ||
      groups.slice(1).some((part) => part.length !== 3)
    ) {
      return undefined;
    }
    whole = groups.join('');
  }
  if (!allDigits(whole) || !allDigits(fraction) || whole + fraction === '') return undefined;
  return { whole, fraction, decimal, grouped };
}

/** The groups of digits between thousands separators: spaces, and `group` if any. */
function splitGroups(whole: string, group: ',' | '.' | undefined): string[] {
  const groups: string[] = [];
  let current = '';
  for (const char of whole) {
    if (char === SPACE_GROUP || char === group) {
      groups.push(current);
      current = '';
    } else current += char;
  }
  groups.push(current);
  return groups;
}

function hasNonZeroDigit(text: string): boolean {
  for (const char of text) if (char >= '1' && char <= '9') return true;
  return false;
}

export const NumberReader = {
  /**
   * Reads a number typed in either language (spec 2.3): a single `,` or `.` is the decimal
   * sign, the same sign repeated, or a space, groups thousands by 3, and when both `,` and
   * `.` appear the last one is the decimal sign. Written by hand, in one pass and without
   * regular expressions (no ReDoS).
   */
  read(raw: string): ReadResult {
    if (raw.length > MAX_INPUT_LENGTH || raw.includes(SPACE_GROUP)) return NOT_A_NUMBER;
    const text = compact(raw);
    if (text === '') return { ok: false, error: 'empty' };

    let at = 0;
    const negative = text.charAt(0) === '-' || text.charAt(0) === '\u2212';
    if (SIGNS.has(text.charAt(0))) at = 1;
    let body = '';
    while (at < text.length && isBodyChar(text.charAt(at))) {
      body += text.charAt(at);
      at += 1;
    }
    const exponent = exponentOf(text.slice(at));
    if (exponent === undefined) return NOT_A_NUMBER;

    const parts = splitDigits(body);
    if (parts === undefined) return NOT_A_NUMBER;
    const { whole, fraction, decimal, grouped } = parts;

    const value = Number(
      `${negative ? '-' : ''}${whole === '' ? '0' : whole}.${fraction === '' ? '0' : fraction}e${exponent === '' ? '0' : exponent}`,
    );
    if (!Number.isFinite(value)) return { ok: false, error: 'too-large' };
    if (value === 0 && hasNonZeroDigit(whole + fraction)) return { ok: false, error: 'too-small' };
    const ambiguous =
      decimal !== undefined &&
      !grouped &&
      exponent === '' &&
      fraction.length === 3 &&
      whole.length >= 1 &&
      whole.length <= 3 &&
      !whole.startsWith('0');
    return {
      ok: true,
      value: value === 0 ? 0 : value,
      notation: { grouped, decimal, ambiguous },
    };
  },
};
