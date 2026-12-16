import { CivilDate, type CivilDateTime, type TimePart } from './CivilDate';

/** The days a picker offers, both included. */
export interface CalendarRange {
  readonly min: CivilDate;
  readonly max: CivilDate;
}

/**
 * Years 1 to 9999: the years an ISO date writes on four digits, as `datetime-local` did.
 * Well inside what Temporal holds (about ±271 800 years, `DATE_LIMITS`).
 */
export const DEFAULT_RANGE: CalendarRange = {
  min: CivilDate.of(1, 1, 1),
  max: CivilDate.of(9999, 12, 31),
};

/** The grid shown: the days of a month, the months of a year, or a page of years. */
export type PickerView = 'days' | 'months' | 'years';

/** Years on one page of the year grid (4 columns, 5 rows). */
export const YEARS_PER_PAGE = 20;

/** Six weeks from the Monday on or before the 1st: the grid keeps its height. */
export function monthWeeks(year: number, month: number): CivilDate[][] {
  const start = CivilDate.of(year, month, 1).startOfWeek();
  return Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => start.addDays(week * 7 + day)),
  );
}

/**
 * What a date-time picker shows, outside React: the value chosen, the day that has the
 * keyboard focus (it also says which month or year is shown), and the grid shown.
 * Moving the focus never changes the value: Enter, Space or a click chooses (WAI-ARIA
 * date picker dialog). Immutable; every date stays inside the range.
 */
export class PickerState {
  private constructor(
    readonly value: CivilDateTime,
    readonly focused: CivilDate,
    readonly view: PickerView,
    readonly range: CalendarRange,
  ) {}

  static open(value: CivilDateTime, range: CalendarRange = DEFAULT_RANGE): PickerState {
    const date = value.date.clamp(range.min, range.max);
    return new PickerState(value.withDate(date), date, 'days', range);
  }

  moveDays(days: number): PickerState {
    return this.focus(this.focused.addDays(days));
  }

  moveMonths(months: number): PickerState {
    return this.focus(this.focused.addMonths(months));
  }

  moveYears(years: number): PickerState {
    return this.focus(this.focused.addYears(years));
  }

  toWeekStart(): PickerState {
    return this.focus(this.focused.startOfWeek());
  }

  toWeekEnd(): PickerState {
    return this.focus(this.focused.endOfWeek());
  }

  /** The ‹ › buttons: a month on the days, a year on the months, a page on the years. */
  step(direction: -1 | 1): PickerState {
    if (this.view === 'days') return this.moveMonths(direction);
    if (this.view === 'months') return this.moveYears(direction);
    return this.moveYears(direction * YEARS_PER_PAGE);
  }

  /** Whether ‹ (-1) or › (1) still leads somewhere inside the range. */
  canGo(direction: -1 | 1): boolean {
    const { min, max } = this.range;
    if (this.view === 'days') {
      const first = CivilDate.of(this.focused.year, this.focused.month, 1);
      return direction < 0
        ? first.compare(min) > 0
        : first.addMonths(1).addDays(-1).compare(max) < 0;
    }
    if (this.view === 'months') {
      return direction < 0 ? this.focused.year > min.year : this.focused.year < max.year;
    }
    const page = this.yearPage();
    return direction < 0 ? page.first > min.year : page.last < max.year;
  }

  /** Chooses the focused day, or the day given (a click); a day out of range is ignored. */
  choose(date: CivilDate = this.focused): PickerState {
    if (this.isOutside(date)) return this;
    return new PickerState(this.value.withDate(date), date, this.view, this.range);
  }

  setTime(part: TimePart, value: number): PickerState {
    return new PickerState(this.value.withTime(part, value), this.focused, this.view, this.range);
  }

  /** « Now »: the value, the focus and the grid go to now. */
  setNow(now: CivilDateTime): PickerState {
    return PickerState.open(now, this.range);
  }

  /** Escape on the month or year grid: back to the days, the focus kept. */
  showDays(): PickerState {
    return new PickerState(this.value, this.focused, 'days', this.range);
  }

  showMonths(): PickerState {
    return new PickerState(this.value, this.focused, 'months', this.range);
  }

  showYears(): PickerState {
    return new PickerState(this.value, this.focused, 'years', this.range);
  }

  /** A month picked on the month grid: back to its days. */
  pickMonth(month: number): PickerState {
    return new PickerState(
      this.value,
      this.clamp(this.focused.withMonth(month)),
      'days',
      this.range,
    );
  }

  /** A year picked on the year grid: on to its months. */
  pickYear(year: number): PickerState {
    return new PickerState(
      this.value,
      this.clamp(this.focused.withYear(year)),
      'months',
      this.range,
    );
  }

  /** The page of years that holds the focused year, cut at the end of the range. */
  yearPage(): { readonly first: number; readonly last: number } {
    const { min, max } = this.range;
    const first =
      min.year + Math.floor((this.focused.year - min.year) / YEARS_PER_PAGE) * YEARS_PER_PAGE;
    return { first, last: Math.min(first + YEARS_PER_PAGE - 1, max.year) };
  }

  isOutside(date: CivilDate): boolean {
    return date.compare(this.range.min) < 0 || date.compare(this.range.max) > 0;
  }

  isOtherMonth(date: CivilDate): boolean {
    return date.year !== this.focused.year || date.month !== this.focused.month;
  }

  private focus(date: CivilDate): PickerState {
    return new PickerState(this.value, this.clamp(date), this.view, this.range);
  }

  private clamp(date: CivilDate): CivilDate {
    return date.clamp(this.range.min, this.range.max);
  }
}
