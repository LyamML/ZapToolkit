import { CronField, FIELD_SPECS, type FieldName, type FieldProblemCode } from './CronField';

export type Macro = '@yearly' | '@monthly' | '@weekly' | '@daily' | '@hourly' | '@reboot';

/** What each macro stands for; `@annually` and `@midnight` are other names of two of them. */
const MACROS: Readonly<Record<string, { readonly macro: Macro; readonly line: string }>> = {
  '@yearly': { macro: '@yearly', line: '0 0 1 1 *' },
  '@annually': { macro: '@yearly', line: '0 0 1 1 *' },
  '@monthly': { macro: '@monthly', line: '0 0 1 * *' },
  '@weekly': { macro: '@weekly', line: '0 0 * * 0' },
  '@daily': { macro: '@daily', line: '0 0 * * *' },
  '@midnight': { macro: '@daily', line: '0 0 * * *' },
  '@hourly': { macro: '@hourly', line: '0 * * * *' },
};

const FIVE: readonly FieldName[] = ['minute', 'hour', 'dayOfMonth', 'month', 'dayOfWeek'];
const SIX: readonly FieldName[] = ['second', ...FIVE];

/** What a field can be made of: digits, * ? / , - #, L, W and three-letter names. */
const FIELD_LIKE = /^(?:[A-Za-z]{3}|[\d*?/,#-]|L|W)+$/i;

function commandOf(parts: readonly string[], from: number): string | undefined {
  const command = parts.slice(from).join(' ');
  return command === '' ? undefined : command;
}

export type CronProblemCode =
  | 'empty'
  | 'too-few-fields'
  | 'too-many-fields'
  | 'year-field'
  | 'unknown-macro'
  | FieldProblemCode;

/** Why a line is not a cron expression: a code for the page to word, the field and piece at fault. */
export interface CronProblem {
  readonly code: CronProblemCode;
  /** The field at fault, when there is one. */
  readonly field?: FieldName;
  /** Its position in the line, from 0. */
  readonly index?: number;
  /** What was written there: the piece of the field, the macro, or the number of fields. */
  readonly token: string;
}

export type CronParsed =
  | { readonly ok: true; readonly value: CronExpression }
  | { readonly ok: false; readonly problem: CronProblem };

/**
 * How the two day fields combine. Vixie cron runs on a day that matches either of them when
 * both are set (`or`); a field written with a leading `*` counts as not set, and then the
 * other one alone decides (`and`, which is the same as only one).
 */
export type DayRule = 'any' | 'day-of-month' | 'day-of-week' | 'or' | 'and';

function fail(problem: CronProblem): CronParsed {
  return { ok: false, problem };
}

/**
 * A cron line: five fields (minute hour day-of-month month day-of-week), or six with the
 * seconds first, or a macro such as `@daily`. Names (JAN, MON), ranges, steps and lists are
 * read, and Quartz's `?`, `L`, `W` and `#` in the day fields. Days of the week count from
 * Sunday as 0 (or 7), as in Unix cron; Quartz's 1 for Sunday is not followed.
 */
export class CronExpression {
  private constructor(
    /** The line as typed, trimmed. */
    readonly source: string,
    readonly macro: Macro | undefined,
    private readonly fields: ReadonlyMap<FieldName, CronField>,
    /** What follows the schedule in a crontab line: the command, not read. */
    readonly command?: string,
  ) {}

  static parse(text: string): CronParsed {
    const source = text.trim().replace(/\s+/g, ' ');
    if (source === '') return fail({ code: 'empty', token: '' });
    const parts = source.split(' ');
    if (source.startsWith('@')) {
      const name = (parts[0] ?? '').toLowerCase();
      const command = commandOf(parts, 1);
      if (name === '@reboot') {
        return { ok: true, value: new CronExpression(source, '@reboot', new Map(), command) };
      }
      const known = MACROS[name];
      if (known === undefined) return fail({ code: 'unknown-macro', token: parts[0] ?? '' });
      const expanded = CronExpression.parse(known.line);
      if (!expanded.ok) return expanded;
      return {
        ok: true,
        value: new CronExpression(source, known.macro, expanded.value.fields, command),
      };
    }
    // A crontab line goes on with its command, which no field looks like.
    const end = parts.findIndex((part, index) => index >= 5 && !FIELD_LIKE.test(part));
    const schedule = end === -1 ? parts : parts.slice(0, end);
    const command = end === -1 ? undefined : commandOf(parts, end);
    if (schedule.length < 5)
      return fail({ code: 'too-few-fields', token: String(schedule.length) });
    if (schedule.length === 7) return fail({ code: 'year-field', token: schedule[6] ?? '' });
    if (schedule.length > 7) {
      return fail({ code: 'too-many-fields', token: String(schedule.length) });
    }
    const names = schedule.length === 6 ? SIX : FIVE;
    const fields = new Map<FieldName, CronField>();
    for (const [index, name] of names.entries()) {
      const field = CronField.parse(schedule[index] ?? '', FIELD_SPECS[name]);
      if (!field.ok) return fail({ ...field.problem, field: name, index });
      fields.set(name, field.value);
    }
    return { ok: true, value: new CronExpression(source, undefined, fields, command) };
  }

  /** `@reboot`: at the start of the cron daemon, never on a schedule. */
  get isReboot(): boolean {
    return this.macro === '@reboot';
  }

  /** Six fields, the first one the seconds. */
  get hasSeconds(): boolean {
    return this.fields.has('second');
  }

  /** A field of the line; the seconds of a five-field line are 0. */
  field(name: FieldName): CronField {
    const field = this.fields.get(name);
    if (field !== undefined) return field;
    const fallback = CronField.parse(name === 'second' ? '0' : '*', FIELD_SPECS[name]);
    if (!fallback.ok) throw new Error(`No default for ${name}`);
    return fallback.value;
  }

  /** The five or six fields as written, or those a macro stands for. */
  get fieldTexts(): readonly string[] {
    return [...this.fields.values()].map((field) => field.source);
  }

  get dayRule(): DayRule {
    const dom = this.field('dayOfMonth');
    const dow = this.field('dayOfWeek');
    // Vixie cron's test: neither field starts with `*`, so either one is enough.
    if (!dom.isStar && !dow.isStar) return 'or';
    if (dom.isEvery && dow.isEvery) return 'any';
    if (dom.isEvery) return 'day-of-week';
    if (dow.isEvery) return 'day-of-month';
    return 'and';
  }

  /** Whether the line runs on this day (month 1–12), by its months and its two day fields. */
  runsOn(year: number, month: number, day: number): boolean {
    if (!this.field('month').has(month)) return false;
    const dom = matchesDayOfMonth(this.field('dayOfMonth'), year, month, day);
    const dow = matchesDayOfWeek(this.field('dayOfWeek'), year, month, day);
    return this.dayRule === 'or' ? dom || dow : dom && dow;
  }
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** 0 for Sunday to 6 for Saturday, in the proleptic Gregorian calendar. */
export function weekdayOf(year: number, month: number, day: number): number {
  const y = month < 3 ? year - 1 : year;
  const offsets = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4];
  return (
    (y +
      Math.floor(y / 4) -
      Math.floor(y / 100) +
      Math.floor(y / 400) +
      (offsets[month - 1] ?? 0) +
      day) %
    7
  );
}

function isWeekday(year: number, month: number, day: number): boolean {
  const weekday = weekdayOf(year, month, day);
  return weekday !== 0 && weekday !== 6;
}

/** Quartz's W: the weekday nearest the day, never in another month. */
function nearestWeekday(year: number, month: number, wanted: number): number {
  const last = daysInMonth(year, month);
  const day = Math.min(wanted, last);
  const weekday = weekdayOf(year, month, day);
  if (weekday === 6) return day === 1 ? 3 : day - 1;
  if (weekday === 0) return day === last ? day - 2 : day + 1;
  return day;
}

function matchesDayOfMonth(field: CronField, year: number, month: number, day: number): boolean {
  if (field.has(day)) return true;
  const last = daysInMonth(year, month);
  return field.specials.some((special) => {
    switch (special.kind) {
      case 'last':
        return day === last - special.offset;
      case 'last-weekday': {
        let lastWeekday = last;
        while (!isWeekday(year, month, lastWeekday)) lastWeekday -= 1;
        return day === lastWeekday;
      }
      case 'nearest-weekday':
        return day === nearestWeekday(year, month, special.day);
      default:
        return false;
    }
  });
}

function matchesDayOfWeek(field: CronField, year: number, month: number, day: number): boolean {
  const weekday = weekdayOf(year, month, day);
  if (field.has(weekday)) return true;
  return field.specials.some((special) => {
    if (special.kind === 'nth') {
      return weekday === special.weekday && Math.ceil(day / 7) === special.nth;
    }
    if (special.kind === 'last-of') {
      return weekday === special.weekday && day + 7 > daysInMonth(year, month);
    }
    return false;
  });
}
