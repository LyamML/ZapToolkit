import type { Locale } from '../../app/i18n/Locale';
import { dayName, monthShort, monthTitle } from './calendarNames';
import { CivilDate } from './CivilDate';
import { monthWeeks, type PickerState } from './PickerState';

/** Columns of the month grid (4 rows) and of the year grid (5 rows). */
export const MONTH_COLUMNS = 3;
export const YEAR_COLUMNS = 4;

/** One cell of the grid shown: a day, a month or a year. */
export interface PickerCell {
  readonly key: string;
  /** What the cell shows: « 14 », « Déc. », « 2026 ». */
  readonly text: string;
  /** What a screen reader says: « lundi 14 décembre 2026 ». */
  readonly name: string;
  readonly focused: boolean;
  readonly selected: boolean;
  readonly today: boolean;
  readonly disabled: boolean;
  /** A day of the months around the one shown. */
  readonly muted: boolean;
  /** The state once the cell is clicked. */
  readonly pick: (state: PickerState) => PickerState;
}

/**
 * The state after a key on the grid shown (WAI-ARIA date picker dialog); undefined for
 * a key the grid does not use. Escape is not here: it closes, or goes back to the days.
 */
export function keyMove(state: PickerState, key: string, shift: boolean): PickerState | undefined {
  const moves =
    state.view === 'days'
      ? dayKeys(state, shift)
      : state.view === 'months'
        ? monthKeys(state)
        : yearKeys(state);
  return moves[key]?.();
}

type Moves = Readonly<Record<string, () => PickerState>>;

function dayKeys(state: PickerState, shift: boolean): Moves {
  return {
    ArrowLeft: () => state.moveDays(-1),
    ArrowRight: () => state.moveDays(1),
    ArrowUp: () => state.moveDays(-7),
    ArrowDown: () => state.moveDays(7),
    Home: () => state.toWeekStart(),
    End: () => state.toWeekEnd(),
    PageUp: () => (shift ? state.moveYears(-1) : state.moveMonths(-1)),
    PageDown: () => (shift ? state.moveYears(1) : state.moveMonths(1)),
    Enter: () => state.choose(),
    ' ': () => state.choose(),
  };
}

function monthKeys(state: PickerState): Moves {
  const { month } = state.focused;
  const column = (month - 1) % MONTH_COLUMNS;
  return {
    ArrowLeft: () => state.moveMonths(-1),
    ArrowRight: () => state.moveMonths(1),
    ArrowUp: () => state.moveMonths(-MONTH_COLUMNS),
    ArrowDown: () => state.moveMonths(MONTH_COLUMNS),
    Home: () => state.moveMonths(-column),
    End: () => state.moveMonths(MONTH_COLUMNS - 1 - column),
    PageUp: () => state.moveYears(-1),
    PageDown: () => state.moveYears(1),
    Enter: () => state.pickMonth(month),
    ' ': () => state.pickMonth(month),
  };
}

function yearKeys(state: PickerState): Moves {
  const { year } = state.focused;
  const page = state.yearPage();
  const column = (year - page.first) % YEAR_COLUMNS;
  return {
    ArrowLeft: () => state.moveYears(-1),
    ArrowRight: () => state.moveYears(1),
    ArrowUp: () => state.moveYears(-YEAR_COLUMNS),
    ArrowDown: () => state.moveYears(YEAR_COLUMNS),
    Home: () => state.moveYears(-column),
    // The last page of the range may end before the end of its row.
    End: () => state.moveYears(Math.min(YEAR_COLUMNS - 1 - column, page.last - year)),
    PageUp: () => state.step(-1),
    PageDown: () => state.step(1),
    Enter: () => state.pickYear(year),
    ' ': () => state.pickYear(year),
  };
}

/** The name of the grid shown: « Décembre 2026 », « 2026 », « 2021 – 2040 ». */
export function gridLabel(state: PickerState, locale: Locale): string {
  const { view, focused } = state;
  if (view === 'days') return monthTitle(locale, focused.year, focused.month);
  if (view === 'months') return String(focused.year);
  const page = state.yearPage();
  return `${String(page.first)} – ${String(page.last)}`;
}

/** The rows of the grid shown: 6 weeks of 7 days, 4 rows of 3 months, 5 rows of 4 years. */
export function gridRows(state: PickerState, today: CivilDate, locale: Locale): PickerCell[][] {
  if (state.view === 'days') return dayRows(state, today, locale);
  if (state.view === 'months') return monthRows(state, today, locale);
  return yearRows(state, today);
}

function dayRows(state: PickerState, today: CivilDate, locale: Locale): PickerCell[][] {
  const { focused, value } = state;
  return monthWeeks(focused.year, focused.month).map((week) =>
    week.map((date) => ({
      key: date.toString(),
      text: String(date.day),
      name: dayName(locale, date),
      focused: date.equals(focused),
      selected: date.equals(value.date),
      today: date.equals(today),
      disabled: state.isOutside(date),
      muted: state.isOtherMonth(date),
      pick: (current: PickerState) => current.choose(date),
    })),
  );
}

function monthRows(state: PickerState, today: CivilDate, locale: Locale): PickerCell[][] {
  const { focused, value, range } = state;
  const year = focused.year;
  const months = Array.from({ length: 12 }, (_, index) => {
    const month = index + 1;
    return {
      key: `${String(year)}-${String(month)}`,
      text: monthShort(locale, month),
      name: monthTitle(locale, year, month),
      focused: focused.month === month,
      selected: value.date.year === year && value.date.month === month,
      today: today.year === year && today.month === month,
      disabled:
        CivilDate.of(year, month, CivilDate.daysInMonth(year, month)).compare(range.min) < 0 ||
        CivilDate.of(year, month, 1).compare(range.max) > 0,
      muted: false,
      pick: (current: PickerState) => current.pickMonth(month),
    };
  });
  return chunk(months, MONTH_COLUMNS);
}

function yearRows(state: PickerState, today: CivilDate): PickerCell[][] {
  const { focused, value } = state;
  const page = state.yearPage();
  const years = Array.from({ length: page.last - page.first + 1 }, (_, index) => {
    const year = page.first + index;
    return {
      key: String(year),
      text: String(year),
      name: String(year),
      focused: focused.year === year,
      selected: value.date.year === year,
      today: today.year === year,
      disabled: false,
      muted: false,
      pick: (current: PickerState) => current.pickYear(year),
    };
  });
  return chunk(years, YEAR_COLUMNS);
}

/** The class names of a cell. */
export function cellClasses(cell: PickerCell): string {
  return [
    'dtp-cell',
    cell.selected ? 'is-selected' : '',
    cell.today ? 'is-today' : '',
    cell.disabled ? 'is-disabled' : '',
    cell.muted ? 'is-muted' : '',
  ]
    .filter((name) => name !== '')
    .join(' ');
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, index * size + size),
  );
}
