/** The fields of a cron line, seconds first when there are six. */
export type FieldName = 'second' | 'minute' | 'hour' | 'dayOfMonth' | 'month' | 'dayOfWeek';

export interface FieldSpec {
  readonly name: FieldName;
  readonly min: number;
  readonly max: number;
  /** Three-letter names, in upper case, of the values from `min`. */
  readonly names?: readonly string[];
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

export const FIELD_SPECS: Readonly<Record<FieldName, FieldSpec>> = {
  second: { name: 'second', min: 0, max: 59 },
  minute: { name: 'minute', min: 0, max: 59 },
  hour: { name: 'hour', min: 0, max: 23 },
  dayOfMonth: { name: 'dayOfMonth', min: 1, max: 31 },
  month: { name: 'month', min: 1, max: 12, names: MONTHS },
  // 0 and 7 are both Sunday, as in Vixie cron.
  dayOfWeek: { name: 'dayOfWeek', min: 0, max: 7, names: DAYS },
};

/** A day that a plain list of numbers cannot say: Quartz's L, W and #. */
export type DaySpecial =
  /** `L`, `L-3`: the last day of the month, or so many days before it. */
  | { readonly kind: 'last'; readonly offset: number }
  /** `LW`: the last weekday (Monday to Friday) of the month. */
  | { readonly kind: 'last-weekday' }
  /** `15W`: the weekday nearest the 15th, within the month. */
  | { readonly kind: 'nearest-weekday'; readonly day: number }
  /** `5#2`: the second Friday of the month. */
  | { readonly kind: 'nth'; readonly weekday: number; readonly nth: number }
  /** `5L`: the last Friday of the month. */
  | { readonly kind: 'last-of'; readonly weekday: number };

/** One comma-separated piece of a field, as written. */
export type FieldTerm =
  | { readonly kind: 'value'; readonly value: number }
  | { readonly kind: 'range'; readonly from: number; readonly to: number }
  | {
      readonly kind: 'step';
      readonly from: number;
      readonly to: number;
      readonly step: number;
      /** Written `*\/n`: from the first value of the field. */
      readonly star: boolean;
    }
  | { readonly kind: 'all' }
  | { readonly kind: 'special'; readonly special: DaySpecial };

export type FieldProblemCode =
  'empty-field' | 'bad-token' | 'out-of-range' | 'bad-step' | 'reversed-range' | 'bad-special';

export interface FieldProblem {
  readonly code: FieldProblemCode;
  /** The piece of the field at fault. */
  readonly token: string;
}

type Read<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly code: FieldProblemCode };

const NUMBER = /^\d+$/;

function fail<T>(code: FieldProblemCode): Read<T> {
  return { ok: false, code };
}

/** A value by its number or its name (`MON`, `jan`), within the field. */
function readValue(text: string, spec: FieldSpec): Read<number> {
  const name = spec.names?.indexOf(text.toUpperCase()) ?? -1;
  if (name >= 0) return { ok: true, value: name + spec.min };
  if (!NUMBER.test(text)) return fail('bad-token');
  const value = Number(text);
  if (value < spec.min || value > spec.max) return fail('out-of-range');
  return { ok: true, value };
}

function readSpecial(token: string, spec: FieldSpec): Read<DaySpecial> | undefined {
  const upper = token.toUpperCase();
  if (spec.name === 'dayOfMonth') {
    if (upper === 'L') return { ok: true, value: { kind: 'last', offset: 0 } };
    if (upper === 'LW') return { ok: true, value: { kind: 'last-weekday' } };
    const before = /^L-(\d+)$/.exec(upper);
    if (before !== null) {
      const offset = Number(before[1]);
      return offset > 30 ? fail('out-of-range') : { ok: true, value: { kind: 'last', offset } };
    }
    const nearest = /^(\d+)W$/.exec(upper);
    if (nearest !== null) {
      const day = readValue(nearest[1] ?? '', spec);
      return day.ok ? { ok: true, value: { kind: 'nearest-weekday', day: day.value } } : day;
    }
  }
  if (spec.name === 'dayOfWeek') {
    if (upper === 'L') return fail('bad-special');
    const nth = /^(\w+)#(\d+)$/.exec(upper);
    if (nth !== null) {
      const day = readValue(nth[1] ?? '', spec);
      if (!day.ok) return day;
      const n = Number(nth[2]);
      if (n < 1 || n > 5) return fail('bad-special');
      return { ok: true, value: { kind: 'nth', weekday: day.value % 7, nth: n } };
    }
    const last = /^(\w+)L$/.exec(upper);
    if (last !== null) {
      const day = readValue(last[1] ?? '', spec);
      return day.ok ? { ok: true, value: { kind: 'last-of', weekday: day.value % 7 } } : day;
    }
  }
  if (/[LW#]/i.test(token) && !/^[A-Z]{3}$/i.test(token) && !token.includes('-')) {
    return fail('bad-special');
  }
  return undefined;
}

function readTerm(token: string, spec: FieldSpec): Read<FieldTerm> {
  const special = readSpecial(token, spec);
  if (special !== undefined) {
    return special.ok ? { ok: true, value: { kind: 'special', special: special.value } } : special;
  }
  const [base = '', stepText, ...rest] = token.split('/');
  if (rest.length > 0) return fail('bad-token');
  let from: number;
  let to: number;
  let star = false;
  if (base === '*' || base === '?') {
    if (base === '?' && stepText !== undefined) return fail('bad-token');
    from = spec.min;
    to = spec.max;
    star = true;
  } else {
    const [first = '', last, ...more] = base.split('-');
    if (more.length > 0) return fail('bad-token');
    const start = readValue(first, spec);
    if (!start.ok) return start;
    from = start.value;
    if (last === undefined) {
      // `5/15` runs from 5 to the end of the field.
      to = stepText === undefined ? from : spec.max;
    } else {
      const end = readValue(last, spec);
      if (!end.ok) return end;
      to = end.value;
      if (to < from) return fail('reversed-range');
    }
  }
  if (stepText === undefined) {
    if (star) return { ok: true, value: { kind: 'all' } };
    return from === to
      ? { ok: true, value: { kind: 'value', value: from } }
      : { ok: true, value: { kind: 'range', from, to } };
  }
  if (!NUMBER.test(stepText) || Number(stepText) === 0) return fail('bad-step');
  return { ok: true, value: { kind: 'step', from, to, step: Number(stepText), star } };
}

function valuesOf(term: FieldTerm, spec: FieldSpec): number[] {
  switch (term.kind) {
    case 'all':
      return range(spec.min, spec.max, 1);
    case 'value':
      return [term.value];
    case 'range':
      return range(term.from, term.to, 1);
    case 'step':
      return range(term.from, term.to, term.step);
    case 'special':
      return [];
  }
}

function range(from: number, to: number, step: number): number[] {
  const values: number[] = [];
  for (let value = from; value <= to; value += step) values.push(value);
  return values;
}

/** One field of a cron line: what was written, the values it allows and its special days. */
export class CronField {
  private constructor(
    readonly spec: FieldSpec,
    /** The field as written. */
    readonly source: string,
    readonly terms: readonly FieldTerm[],
    /** The values allowed, sorted, Sunday always 0. */
    readonly values: readonly number[],
  ) {}

  static parse(
    source: string,
    spec: FieldSpec,
  ):
    | { readonly ok: true; readonly value: CronField }
    | { readonly ok: false; readonly problem: FieldProblem } {
    if (source === '') return { ok: false, problem: { code: 'empty-field', token: '' } };
    const terms: FieldTerm[] = [];
    for (const token of source.split(',')) {
      if (token === '') return { ok: false, problem: { code: 'bad-token', token: source } };
      const term = readTerm(token, spec);
      if (!term.ok) return { ok: false, problem: { code: term.code, token } };
      terms.push(term.value);
    }
    const values = new Set<number>();
    for (const term of terms) {
      for (const value of valuesOf(term, spec)) {
        values.add(spec.name === 'dayOfWeek' ? value % 7 : value);
      }
    }
    const sorted = [...values].sort((a, b) => a - b);
    return { ok: true, value: new CronField(spec, source, terms, sorted) };
  }

  get name(): FieldName {
    return this.spec.name;
  }

  /** The day specials (L, W, #) of the field. */
  get specials(): readonly DaySpecial[] {
    return this.terms.flatMap((term) => (term.kind === 'special' ? [term.special] : []));
  }

  /**
   * Written with a leading `*` or `?`, as Vixie cron checks it: such a day field does not
   * count as set when the other day field is (`*\/2` included).
   */
  get isStar(): boolean {
    return this.source.startsWith('*') || this.source.startsWith('?');
  }

  /** Every value of the field allowed, nothing special. */
  get isEvery(): boolean {
    const size = this.spec.name === 'dayOfWeek' ? 7 : this.spec.max - this.spec.min + 1;
    return this.values.length === size && this.specials.length === 0;
  }

  has(value: number): boolean {
    return this.values.includes(value);
  }
}
