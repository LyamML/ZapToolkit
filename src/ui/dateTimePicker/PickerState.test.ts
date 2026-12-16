import { CivilDate, CivilDateTime } from './CivilDate';
import { DEFAULT_RANGE, PickerState, YEARS_PER_PAGE, monthWeeks } from './PickerState';

function at(text: string): CivilDateTime {
  const value = CivilDateTime.parse(text);
  if (value === undefined) throw new Error(`Bad date-time ${text}`);
  return value;
}

function open(text = '2026-12-14T14:32:08'): PickerState {
  return PickerState.open(at(text));
}

describe('monthWeeks', () => {
  it('always gives six weeks from Monday, with the days around the month', () => {
    const weeks = monthWeeks(2026, 12);
    expect(weeks).toHaveLength(6);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks[0]?.[0]?.toString()).toBe('2026-11-30');
    expect(weeks[5]?.[6]?.toString()).toBe('2027-01-10');
  });

  it('starts on the first when the month starts on a Monday', () => {
    expect(monthWeeks(2027, 2)[0]?.[0]?.toString()).toBe('2027-02-01');
  });
});

describe('PickerState', () => {
  it('opens on the value, on the grid of its month', () => {
    const state = open();
    expect(state.view).toBe('days');
    expect(state.value.toString()).toBe('2026-12-14T14:32:08');
    expect(state.focused.toString()).toBe('2026-12-14');
  });

  it('keeps an opening value inside the range', () => {
    const range = { min: CivilDate.of(2000, 1, 1), max: CivilDate.of(2000, 12, 31) };
    expect(PickerState.open(at('1990-06-01T10:00:00'), range).value.toString()).toBe(
      '2000-01-01T10:00:00',
    );
  });

  it('moves the focus without choosing (arrows, Home, End, PageUp, PageDown)', () => {
    const state = open();
    expect(state.moveDays(1).focused.toString()).toBe('2026-12-15');
    expect(state.moveDays(-7).focused.toString()).toBe('2026-12-07');
    expect(state.toWeekStart().focused.toString()).toBe('2026-12-14');
    expect(state.toWeekEnd().focused.toString()).toBe('2026-12-20');
    expect(state.moveMonths(-1).focused.toString()).toBe('2026-11-14');
    expect(state.moveYears(1).focused.toString()).toBe('2027-12-14');
    expect(state.moveDays(1).value.toString()).toBe('2026-12-14T14:32:08');
  });

  it('chooses the focused day, or a day clicked, and keeps the time', () => {
    const state = open().moveDays(3).choose();
    expect(state.value.toString()).toBe('2026-12-17T14:32:08');
    const clicked = open().choose(CivilDate.of(2027, 1, 2));
    expect(clicked.value.toString()).toBe('2027-01-02T14:32:08');
    expect(clicked.focused.toString()).toBe('2027-01-02');
  });

  it('stops at the edges of the range', () => {
    const first = open('0001-01-01T00:00:00');
    expect(first.moveDays(-1).focused.toString()).toBe('0001-01-01');
    expect(first.moveYears(-1).focused.toString()).toBe('0001-01-01');
    expect(first.canGo(-1)).toBe(false);
    expect(first.canGo(1)).toBe(true);
    const last = open('9999-12-31T23:59:59');
    expect(last.moveMonths(1).focused.toString()).toBe('9999-12-31');
    expect(last.canGo(1)).toBe(false);
    expect(last.isOutside(CivilDate.of(10_000, 1, 1))).toBe(true);
    expect(last.isOutside(CivilDate.of(9999, 1, 1))).toBe(false);
    expect(DEFAULT_RANGE.min.toString()).toBe('0001-01-01');
    expect(DEFAULT_RANGE.max.toString()).toBe('9999-12-31');
  });

  it('refuses to choose a day out of the range', () => {
    const last = open('9999-12-31T00:00:00');
    expect(last.choose(CivilDate.of(10_000, 1, 1)).value.toString()).toBe('9999-12-31T00:00:00');
  });

  it('goes to the month or the year, then back to the days', () => {
    const months = open().showMonths();
    expect(months.view).toBe('months');
    expect(months.step(-1).focused.toString()).toBe('2025-12-14');
    const backInMarch = months.pickMonth(3);
    expect(backInMarch.view).toBe('days');
    expect(backInMarch.focused.toString()).toBe('2026-03-14');
    const years = months.showYears();
    expect(years.view).toBe('years');
    expect(years.pickYear(1970).view).toBe('months');
    expect(years.pickYear(1970).focused.toString()).toBe('1970-12-14');
  });

  it('goes back to the days from the months or the years, the focus kept', () => {
    const back = open().moveMonths(2).showYears().showDays();
    expect(back.view).toBe('days');
    expect(back.focused.toString()).toBe('2027-02-14');
  });

  it('pages the years by twenty, from the first year of the range', () => {
    const years = open().showYears();
    expect(years.yearPage()).toEqual({ first: 2021, last: 2040 });
    expect(years.step(-1).yearPage()).toEqual({ first: 2001, last: 2020 });
    expect(years.step(-1).focused.year).toBe(2006);
    expect(YEARS_PER_PAGE).toBe(20);
    expect(open('9999-01-01T00:00:00').showYears().yearPage()).toEqual({ first: 9981, last: 9999 });
  });

  it('steps by month on the days, by year on the months', () => {
    expect(open().step(1).focused.toString()).toBe('2027-01-14');
    expect(open().showMonths().step(1).focused.toString()).toBe('2027-12-14');
  });

  it('changes the time, one part at a time', () => {
    const state = open().setTime('hour', 9).setTime('minute', 0).setTime('second', 59);
    expect(state.value.toString()).toBe('2026-12-14T09:00:59');
  });

  it('« Now » moves the choice, the focus and the grid to now', () => {
    const state = open().showYears().setNow(at('2030-02-03T04:05:06'));
    expect(state.value.toString()).toBe('2030-02-03T04:05:06');
    expect(state.focused.toString()).toBe('2030-02-03');
    expect(state.view).toBe('days');
  });

  it('says which days are of another month', () => {
    const state = open();
    expect(state.isOtherMonth(CivilDate.of(2026, 11, 30))).toBe(true);
    expect(state.isOtherMonth(CivilDate.of(2026, 12, 1))).toBe(false);
  });
});
