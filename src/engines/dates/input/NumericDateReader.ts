import { DateError } from '../DateError';
import type { DayMonthOrder, OrderChoice, ReadOptions, Reading } from '../Reading';
import type { TemporalApi } from '../TemporalProvider';
import type { InputReader, ReaderInput } from './InputReader';
import { readTime, TIME_PATTERN, type TimeFields } from './TimeOfDay';
import { WallClock } from './WallClock';

/** `03/04/2026`, `3-4-2026`, `03.04.2026`, then an optional time (`14:30`, `14h30`, `2:30 PM`). */
const NUMERIC = new RegExp(
  `^(\\d{1,2})([/.-])(\\d{1,2})\\2(\\d+)(?:(?: ?, ?| (?:a|at) | |t)${TIME_PATTERN})?$`,
);

/** The order the page reads first: day / month, except an English page in the US. */
export function pageOrder(options: ReadOptions): DayMonthOrder {
  return options.locale === 'en' && options.usRegion ? 'month-day' : 'day-month';
}

/**
 * The full year a two-digit one most likely means, for the message only (E3): the
 * year is never guessed for the reading itself.
 */
export function fullYear(twoDigits: number, today: number): number {
  const century = Math.floor(today / 100) * 100;
  const year = century + twoDigits;
  return year > today + 50 ? year - 100 : year;
}

/**
 * Numeric dates, read day / month or month / day by the page's language (spec § 2.6,
 * point 3). When both readings give a date, the other one is offered (A3); when only
 * one does, it is taken and said.
 */
export class NumericDateReader implements InputReader {
  private readonly clock: WallClock;

  constructor(private readonly temporal: TemporalApi) {
    this.clock = new WallClock(temporal);
  }

  read({ folded, options }: ReaderInput): Reading | undefined {
    const parts = NUMERIC.exec(folded);
    if (parts === null) return undefined;
    const [, first = '', , second = '', yearText = '', time] = parts;
    if (yearText.length === 2) {
      const today = options.now.toZonedDateTimeISO(options.zone).year;
      throw new DateError('two-digit-year', { year: fullYear(Number(yearText), today) });
    }
    if (yearText.length !== 4) return undefined;
    const year = Number(yearText);
    const a = Number(first);
    const b = Number(second);
    const order = this.chooseOrder(a, b, year, options);
    const [month, day] = order.used === 'day-month' ? [b, a] : [a, b];
    const fields: TimeFields | undefined = time === undefined ? undefined : readTime(time);
    const wall = this.clock.dateTime({ year, month, day }, fields);
    const placed = this.clock.place(wall, options.zone, options.disambiguation);
    return {
      ...placed,
      source: { kind: 'date', hasTime: fields !== undefined, zone: options.zone, order },
    };
  }

  private chooseOrder(a: number, b: number, year: number, options: ReadOptions): OrderChoice {
    const wanted = options.order ?? pageOrder(options);
    const other: DayMonthOrder = wanted === 'day-month' ? 'month-day' : 'day-month';
    const reason = options.order === undefined ? 'page' : 'user';
    const wantedWorks = this.exists(a, b, year, wanted);
    const otherWorks = a !== b && this.exists(a, b, year, other);
    if (wantedWorks && otherWorks) {
      const [month, day] = other === 'day-month' ? [b, a] : [a, b];
      return { used: wanted, reason, alternative: { month, day } };
    }
    if (!wantedWorks && otherWorks) return { used: other, reason: 'only' };
    // Neither, or only the wanted one: read the wanted way; a wrong date says what is wrong.
    return { used: wanted, reason };
  }

  private exists(a: number, b: number, year: number, order: DayMonthOrder): boolean {
    const [month, day] = order === 'day-month' ? [b, a] : [a, b];
    if (month < 1 || month > 12 || day < 1) return false;
    return day <= this.temporal.PlainYearMonth.from({ year, month }).daysInMonth;
  }
}
