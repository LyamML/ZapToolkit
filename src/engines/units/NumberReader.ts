/** How the number was written, so the page can show what it read when there is a doubt. */
export interface Notation {
  /** A thousands separator was used (`1 234`, `1.234,5`). */
  readonly grouped: boolean;
  /** The decimal sign typed, if any. */
  readonly decimal: ',' | '.' | undefined;
  /** `1,234` or `1.234`: a decimal sign that could be read as a thousands separator. */
  readonly ambiguous: boolean;
}

export type ReadError = 'empty' | 'not-a-number' | 'too-large';

export type ReadResult =
  | { readonly ok: true; readonly value: number; readonly notation: Notation }
  | { readonly ok: false; readonly error: ReadError };

/** The longest text read (spec 2.3, E2): the field stops there. */
export const MAX_INPUT_LENGTH = 64;

/** Spaces of every kind and apostrophes group thousands; they are skipped. */
const SKIPPED = new Set([' ', '\t', '\u00a0', '\u2009', '\u202f', "'", '’']);
const SIGNS = new Set(['+', '-', '\u2212']);
const TIMES = new Set(['×', 'x', 'X', '*']);
const SUPERSCRIPT_DIGITS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const SUPERSCRIPT_MINUS = '⁻';
const SUPERSCRIPT_PLUS = '⁺';

const NOT_A_NUMBER: ReadResult = { ok: false, error: 'not-a-number' };

function isDigit(char: string | undefined): boolean {
  return char !== undefined && char >= '0' && char <= '9';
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

/** The text without its spaces, and whether a space sat between two digits. */
function compact(text: string): { readonly text: string; readonly spaced: boolean } {
  let kept = '';
  let spaced = false;
  let pending = false;
  for (const char of text) {
    if (SKIPPED.has(char)) {
      pending = pending || isDigit(kept.at(-1));
      continue;
    }
    if (pending && isDigit(char)) spaced = true;
    pending = false;
    kept += char;
  }
  return { text: kept, spaced };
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

/**
 * Reads a number typed in either language (spec 2.3): a single `,` or `.` is the decimal
 * sign, the same sign repeated groups thousands, and when both appear the last one is the
 * decimal sign. Written by hand, in one pass and without regular expressions (no ReDoS).
 */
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
  if (group !== undefined) {
    const groups = whole.split(group);
    if (groups[0] === '' || groups.slice(1).some((part) => part.length !== 3)) return undefined;
    whole = groups.join('');
  }
  if (!allDigits(whole) || !allDigits(fraction) || whole + fraction === '') return undefined;
  return { whole, fraction, decimal, grouped: group !== undefined };
}

export const NumberReader = {
  read(raw: string): ReadResult {
    if (raw.length > MAX_INPUT_LENGTH) return NOT_A_NUMBER;
    const { text, spaced } = compact(raw);
    if (text === '') return { ok: false, error: 'empty' };

    let at = 0;
    const negative = text.charAt(0) === '-' || text.charAt(0) === '\u2212';
    if (SIGNS.has(text.charAt(0))) at = 1;
    let body = '';
    while (at < text.length && (isDigit(text[at]) || text[at] === ',' || text[at] === '.')) {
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
      notation: { grouped: grouped || spaced, decimal, ambiguous },
    };
  },
};
