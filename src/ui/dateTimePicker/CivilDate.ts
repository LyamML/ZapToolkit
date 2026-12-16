/**
 * A day of the proleptic Gregorian calendar, without time nor zone: what a calendar grid
 * shows. Pure arithmetic, no `Date` nor Temporal, so that any page can use the picker
 * without loading the Temporal polyfill. Immutable: every change gives a new date.
 */
export class CivilDate {
  private constructor(
    readonly year: number,
    /** 1 to 12. */
    readonly month: number,
    /** 1 to the length of the month. */
    readonly day: number,
  ) {}

  /** A day that exists; a `RangeError` otherwise. */
  static of(year: number, month: number, day: number): CivilDate {
    if (
      !Number.isInteger(year) ||
      !Number.isInteger(month) ||
      !Number.isInteger(day) ||
      month < 1 ||
      month > 12 ||
      day < 1 ||
      day > CivilDate.daysInMonth(year, month)
    ) {
      throw new RangeError(`No such day: ${String(year)}-${String(month)}-${String(day)}`);
    }
    return new CivilDate(year, month, day);
  }

  static isLeapYear(year: number): boolean {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  }

  static daysInMonth(year: number, month: number): number {
    if (month === 2) return CivilDate.isLeapYear(year) ? 29 : 28;
    return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
  }

  /** The day `days` after 1970-01-01 (negative before). */
  static fromEpochDays(days: number): CivilDate {
    // Howard Hinnant's civil_from_days: eras of 400 years, years starting in March.
    const z = days + 719_468;
    const era = Math.floor(z / 146_097);
    const dayOfEra = z - era * 146_097;
    const yearOfEra = Math.floor(
      (dayOfEra -
        Math.floor(dayOfEra / 1460) +
        Math.floor(dayOfEra / 36_524) -
        Math.floor(dayOfEra / 146_096)) /
        365,
    );
    const dayOfYear =
      dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
    const shiftedMonth = Math.floor((5 * dayOfYear + 2) / 153);
    const day = dayOfYear - Math.floor((153 * shiftedMonth + 2) / 5) + 1;
    const month = shiftedMonth < 10 ? shiftedMonth + 3 : shiftedMonth - 9;
    const year = yearOfEra + era * 400 + (month <= 2 ? 1 : 0);
    return new CivilDate(year, month, day);
  }

  /** Days from 1970-01-01 to this day (negative before). */
  toEpochDays(): number {
    const year = this.month <= 2 ? this.year - 1 : this.year;
    const era = Math.floor(year / 400);
    const yearOfEra = year - era * 400;
    const shiftedMonth = this.month > 2 ? this.month - 3 : this.month + 9;
    const dayOfYear = Math.floor((153 * shiftedMonth + 2) / 5) + this.day - 1;
    const dayOfEra =
      yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
    return era * 146_097 + dayOfEra - 719_468;
  }

  /** ISO day of the week: 1 for Monday to 7 for Sunday. */
  dayOfWeek(): number {
    // 1970-01-01 was a Thursday (4).
    return ((((this.toEpochDays() + 3) % 7) + 7) % 7) + 1;
  }

  addDays(days: number): CivilDate {
    return CivilDate.fromEpochDays(this.toEpochDays() + days);
  }

  /** Same day in another month, or the last day of that month when it is shorter. */
  addMonths(months: number): CivilDate {
    const index = this.year * 12 + (this.month - 1) + months;
    const year = Math.floor(index / 12);
    return this.inMonth(year, index - year * 12 + 1);
  }

  addYears(years: number): CivilDate {
    return this.inMonth(this.year + years, this.month);
  }

  withMonth(month: number): CivilDate {
    return this.inMonth(this.year, month);
  }

  withYear(year: number): CivilDate {
    return this.inMonth(year, this.month);
  }

  /** The Monday of this week (ISO weeks). */
  startOfWeek(): CivilDate {
    return this.addDays(1 - this.dayOfWeek());
  }

  /** The Sunday of this week. */
  endOfWeek(): CivilDate {
    return this.addDays(7 - this.dayOfWeek());
  }

  compare(other: CivilDate): number {
    return this.year - other.year || this.month - other.month || this.day - other.day;
  }

  equals(other: CivilDate): boolean {
    return this.compare(other) === 0;
  }

  clamp(min: CivilDate, max: CivilDate): CivilDate {
    if (this.compare(min) < 0) return min;
    if (this.compare(max) > 0) return max;
    return this;
  }

  /** `YYYY-MM-DD`, for years 0 to 9999. */
  toString(): string {
    return `${pad(this.year, 4)}-${pad(this.month)}-${pad(this.day)}`;
  }

  private inMonth(year: number, month: number): CivilDate {
    return new CivilDate(year, month, Math.min(this.day, CivilDate.daysInMonth(year, month)));
  }
}

export type TimePart = 'hour' | 'minute' | 'second';

const TIME_MAX: Readonly<Record<TimePart, number>> = { hour: 23, minute: 59, second: 59 };

/** The highest value of a part of the time (the lowest is 0). */
export function timeMax(part: TimePart): number {
  return TIME_MAX[part];
}

const LOCAL_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

/** A wall time: a day and a time to the second, without zone (`datetime-local`). */
export class CivilDateTime {
  private constructor(
    readonly date: CivilDate,
    readonly hour: number,
    readonly minute: number,
    readonly second: number,
  ) {}

  static of(date: CivilDate, hour: number, minute: number, second: number): CivilDateTime {
    checkPart('hour', hour);
    checkPart('minute', minute);
    checkPart('second', second);
    return new CivilDateTime(date, hour, minute, second);
  }

  /** `YYYY-MM-DDTHH:mm` or `YYYY-MM-DDTHH:mm:ss`; undefined for anything else. */
  static parse(text: string): CivilDateTime | undefined {
    const match = LOCAL_DATE_TIME.exec(text);
    if (match === null) return undefined;
    const part = (index: number): number => Number(match[index] ?? 0);
    try {
      return CivilDateTime.of(CivilDate.of(part(1), part(2), part(3)), part(4), part(5), part(6));
    } catch (error) {
      if (error instanceof RangeError) return undefined;
      throw error;
    }
  }

  /** The wall time of a `Date` on this device. */
  static fromLocalDate(value: Date): CivilDateTime {
    return CivilDateTime.of(
      CivilDate.of(value.getFullYear(), value.getMonth() + 1, value.getDate()),
      value.getHours(),
      value.getMinutes(),
      value.getSeconds(),
    );
  }

  withDate(date: CivilDate): CivilDateTime {
    return new CivilDateTime(date, this.hour, this.minute, this.second);
  }

  withTime(part: TimePart, value: number): CivilDateTime {
    checkPart(part, value);
    return new CivilDateTime(
      this.date,
      part === 'hour' ? value : this.hour,
      part === 'minute' ? value : this.minute,
      part === 'second' ? value : this.second,
    );
  }

  /** `YYYY-MM-DDTHH:mm:ss`, as a `datetime-local` field with `step="1"` writes it. */
  toString(): string {
    return `${this.date.toString()}T${pad(this.hour)}:${pad(this.minute)}:${pad(this.second)}`;
  }
}

function checkPart(part: TimePart, value: number): void {
  if (!Number.isInteger(value) || value < 0 || value > TIME_MAX[part]) {
    throw new RangeError(`No such ${part}: ${String(value)}`);
  }
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}
