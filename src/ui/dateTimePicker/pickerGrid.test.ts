import { CivilDate, CivilDateTime } from './CivilDate';
import { PickerState } from './PickerState';
import { cellClasses, gridLabel, gridRows, keyMove } from './pickerGrid';

function open(text = '2026-12-14T14:32:08'): PickerState {
  const value = CivilDateTime.parse(text);
  if (value === undefined) throw new Error(`Bad date-time ${text}`);
  return PickerState.open(value);
}

function press(state: PickerState, ...keys: string[]): PickerState {
  return keys.reduce((current, key) => {
    const next = keyMove(current, key, false);
    if (next === undefined) throw new Error(`Key ${key} unused`);
    return next;
  }, state);
}

const TODAY = CivilDate.of(2026, 12, 11);

function defined<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('Missing');
  return value;
}

describe('keyMove', () => {
  it('moves on the days, Shift PageUp by a year, and ignores other keys', () => {
    const state = open();
    expect(press(state, 'ArrowRight', 'ArrowDown').focused.toString()).toBe('2026-12-22');
    expect(press(state, 'End').focused.toString()).toBe('2026-12-20');
    expect(keyMove(state, 'PageUp', true)?.focused.toString()).toBe('2025-12-14');
    expect(press(state, ' ').value.toString()).toBe('2026-12-14T14:32:08');
    expect(keyMove(state, 'a', false)).toBeUndefined();
    expect(keyMove(state, 'Escape', false)).toBeUndefined();
  });

  it('goes to the ends of a row of months with Home and End', () => {
    const months = open().showMonths();
    expect(press(months, 'Home').focused.month).toBe(10);
    expect(press(months, 'End').focused.month).toBe(12);
    const may = press(months, 'ArrowUp', 'ArrowUp', 'ArrowLeft', 'ArrowLeft');
    expect(may.focused.month).toBe(4);
    expect(press(may, 'End').focused.month).toBe(6);
    expect(press(may, 'Enter').view).toBe('days');
    expect(press(months, 'PageDown').focused.year).toBe(2027);
  });

  it('goes to the ends of a row of years with Home and End', () => {
    const years = open().showYears();
    expect(press(years, 'Home').focused.year).toBe(2025);
    expect(press(years, 'End').focused.year).toBe(2028);
    expect(press(years, 'ArrowUp').focused.year).toBe(2022);
    expect(press(years, ' ').view).toBe('months');
    // The last page stops at 9999, before the end of its row.
    const last = open('9997-01-01T00:00:00').showYears();
    expect(press(last, 'End').focused.year).toBe(9999);
  });
});

describe('gridRows', () => {
  it('builds six weeks of days with their flags', () => {
    const rows = gridRows(open(), TODAY, 'en');
    expect(rows).toHaveLength(6);
    const cells = rows.flat();
    const selected = cells.find((cell) => cell.selected);
    expect(selected?.name).toBe('Monday, December 14, 2026');
    expect(selected?.focused).toBe(true);
    expect(cells.find((cell) => cell.today)?.text).toBe('11');
    expect(cells[0]?.muted).toBe(true);
    expect(cellClasses(defined(cells[0]))).toBe('dtp-cell is-muted');
  });

  it('builds four rows of months and five rows of years', () => {
    const months = gridRows(open().showMonths(), TODAY, 'fr');
    expect(months.map((row) => row.length)).toEqual([3, 3, 3, 3]);
    expect(months[3]?.[2]?.text).toBe('Déc.');
    expect(cellClasses(defined(months[3]?.[2]))).toBe('dtp-cell is-selected is-today');
    const years = gridRows(open().showYears(), TODAY, 'en');
    expect(years.map((row) => row.length)).toEqual([4, 4, 4, 4, 4]);
  });

  it('marks the months out of the range', () => {
    const first = gridRows(open('0001-03-01T00:00:00').showMonths(), TODAY, 'en').flat();
    expect(first.every((cell) => !cell.disabled)).toBe(true);
    const cells = gridRows(
      PickerState.open(open().value, {
        min: CivilDate.of(2026, 3, 1),
        max: CivilDate.of(2026, 10, 31),
      }).showMonths(),
      TODAY,
      'en',
    ).flat();
    expect(cells.filter((cell) => cell.disabled).map((cell) => cell.text)).toEqual([
      'Jan',
      'Feb',
      'Nov',
      'Dec',
    ]);
  });

  it('names the grid shown', () => {
    expect(gridLabel(open(), 'fr')).toBe('Décembre 2026');
    expect(gridLabel(open().showMonths(), 'en')).toBe('2026');
    expect(gridLabel(open().showYears(), 'en')).toBe('2021 – 2040');
  });
});
