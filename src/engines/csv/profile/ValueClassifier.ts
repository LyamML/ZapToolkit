/**
 * What a cell holds, for the profile, the sort and the filters only: the text of the cell is
 * never written again from it (spec § 2.5).
 */
export type ValueClass =
  | 'empty'
  /** `12`, `-3`, `1 234` (spaces of thousands: plain, no-break, thin no-break). */
  | 'integer'
  /** `12.5`. */
  | 'decimal'
  /** `1 234,56`, `0,5`. */
  | 'decimal-comma'
  /** `true`, `false`, `oui`, `non`, any case. */
  | 'boolean'
  /** `2026-03-15`, with a time at times. */
  | 'date-iso'
  /** `15/03/2026`, day first. */
  | 'date-fr'
  | 'email'
  | 'url'
  | 'text';

export interface ClassifiedValue {
  readonly kind: ValueClass;
  /** The number of a number, the time (ms since 1970, UTC) of a date. */
  readonly value?: number;
}

/** Past 15 digits a double may round: such a value stays text (identifiers, SIRET…). */
const MAX_DIGITS = 15;

const THOUSANDS = '[ \\u00a0\\u202f]';
const INTEGER = new RegExp(`^-?(?:0|[1-9]\\d{0,2}(?:${THOUSANDS}\\d{3})+|[1-9]\\d*)$`, 'u');
const DECIMAL = /^-?(?:0|[1-9]\d*)\.\d+$/;
const DECIMAL_COMMA = new RegExp(
  `^-?(?:0|[1-9]\\d{0,2}(?:${THOUSANDS}\\d{3})+|[1-9]\\d*),\\d+$`,
  'u',
);
const BOOLEAN = /^(?:true|false|oui|non)$/i;
const DATE_ISO =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|([+-])(\d{2}):?(\d{2}))?)?$/;
const DATE_FR = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
/** A simple, documented check (spec § 2.4): one `@`, a dot in the domain, no space. */
const EMAIL = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
const SPACES = /[ \u00a0\u202f]/g;

const EMPTY: ClassifiedValue = { kind: 'empty' };
const TEXT: ClassifiedValue = { kind: 'text' };

/**
 * Classes the text of a cell (spec § 2.5). The spaces at its edges are not looked at (they
 * are reported apart). The strict rules of the data formats tool hold: `007`, `+33…` and
 * numbers of more than 15 digits are text; a date must exist in the calendar.
 */
export function classifyValue(raw: string): ClassifiedValue {
  const text = raw.trim();
  if (text === '') return EMPTY;
  const first = text.charCodeAt(0);
  const digitLike = (first >= 0x30 && first <= 0x39) || first === 0x2d;
  if (digitLike) {
    const read = numberOrDate(text);
    if (read !== TEXT) return read;
  }
  if (BOOLEAN.test(text)) return { kind: 'boolean' };
  if (EMAIL.test(text)) return { kind: 'email' };
  if (isWebAddress(text)) return { kind: 'url' };
  return TEXT;
}

function numberOrDate(text: string): ClassifiedValue {
  if (countDigits(text) <= MAX_DIGITS) {
    if (INTEGER.test(text)) return { kind: 'integer', value: Number(text.replace(SPACES, '')) };
    if (DECIMAL.test(text)) return { kind: 'decimal', value: Number(text) };
    if (DECIMAL_COMMA.test(text)) {
      return { kind: 'decimal-comma', value: Number(text.replace(SPACES, '').replace(',', '.')) };
    }
  }
  const iso = isoTime(text);
  if (iso !== undefined) return { kind: 'date-iso', value: iso };
  const fr = frTime(text);
  if (fr !== undefined) return { kind: 'date-fr', value: fr };
  return TEXT;
}

function isWebAddress(text: string): boolean {
  if (!/^https?:\/\/\S+$/i.test(text)) return false;
  try {
    return new URL(text).protocol.startsWith('http');
  } catch {
    return false;
  }
}

function countDigits(text: string): number {
  let digits = 0;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code >= 0x30 && code <= 0x39) digits += 1;
  }
  return digits;
}

/** The time of a day of the calendar, or nothing when it does not exist (`2026-02-30`). */
function dayTime(year: number, month: number, day: number): number | undefined {
  if (month < 1 || month > 12 || day < 1) return undefined;
  const time = Date.UTC(year, month - 1, day);
  return new Date(time).getUTCDate() === day ? time : undefined;
}

/** The UTC time of an ISO date: an offset moves it, a fraction keeps its milliseconds. */
function isoTime(text: string): number | undefined {
  const match = DATE_ISO.exec(text);
  if (match === null) return undefined;
  const [, year, month, day, hours, minutes, seconds, fraction, , sign, offH, offM] = match;
  const base = dayTime(Number(year), Number(month), Number(day));
  if (base === undefined) return undefined;
  const h = Number(hours ?? 0);
  const m = Number(minutes ?? 0);
  const s = Number(seconds ?? 0);
  if (h > 23 || m > 59 || s > 59) return undefined;
  const offsetHours = Number(offH ?? 0);
  const offsetMinutes = Number(offM ?? 0);
  if (offsetHours > 23 || offsetMinutes > 59) return undefined;
  const offset = (sign === '-' ? -1 : 1) * (offsetHours * 60 + offsetMinutes);
  const milliseconds = Number(`${fraction ?? ''}000`.slice(0, 3));
  return base + ((h * 60 + m - offset) * 60 + s) * 1000 + milliseconds;
}

function frTime(text: string): number | undefined {
  const match = DATE_FR.exec(text);
  if (match === null) return undefined;
  const [, day, month, year] = match;
  return dayTime(Number(year), Number(month), Number(day));
}

/** The families a column's type is chosen among (spec § 2.5, question 24). */
export type ColumnFamily =
  'number-dot' | 'number-comma' | 'date-iso' | 'date-fr' | 'boolean' | 'email' | 'url';

export const COLUMN_FAMILIES: readonly ColumnFamily[] = [
  'number-dot',
  'number-comma',
  'date-iso',
  'date-fr',
  'boolean',
  'email',
  'url',
];

/** Whether a class of value belongs to a family: an integer fits both kinds of decimals. */
export function inFamily(kind: ValueClass, family: ColumnFamily): boolean {
  switch (family) {
    case 'number-dot':
      return kind === 'integer' || kind === 'decimal';
    case 'number-comma':
      return kind === 'integer' || kind === 'decimal-comma';
    default:
      return kind === family;
  }
}

/** The type shown under a header (spec § 4, « Textes »). */
export type ColumnType = 'number' | 'date' | 'boolean' | 'email' | 'url' | 'text';

export function typeOfFamily(family: ColumnFamily | undefined): ColumnType {
  switch (family) {
    case 'number-dot':
    case 'number-comma':
      return 'number';
    case 'date-iso':
    case 'date-fr':
      return 'date';
    case undefined:
      return 'text';
    default:
      return family;
  }
}

/**
 * The value a filter compares with (`> 100`, `≥ 2026-01-01`): a number in either style or a
 * date in either form, as the column's type asks; nothing when it does not read.
 */
export function comparableOf(text: string, type: ColumnType): number | undefined {
  const classified = classifyValue(text);
  if (type === 'number') {
    return classified.kind === 'integer' ||
      classified.kind === 'decimal' ||
      classified.kind === 'decimal-comma'
      ? classified.value
      : undefined;
  }
  if (type === 'date') {
    return classified.kind === 'date-iso' || classified.kind === 'date-fr'
      ? classified.value
      : undefined;
  }
  return undefined;
}
