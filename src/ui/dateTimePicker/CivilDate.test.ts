import { CivilDate, CivilDateTime } from './CivilDate';

function date(text: string): CivilDate {
  const parsed = CivilDateTime.parse(`${text}T00:00:00`);
  if (parsed === undefined) throw new Error(`Bad date ${text}`);
  return parsed.date;
}

describe('CivilDate', () => {
  it('refuses a day that does not exist', () => {
    expect(() => CivilDate.of(2026, 2, 29)).toThrow(RangeError);
    expect(() => CivilDate.of(2026, 13, 1)).toThrow(RangeError);
    expect(() => CivilDate.of(2026, 1, 0)).toThrow(RangeError);
    expect(() => CivilDate.of(2026.5, 1, 1)).toThrow(RangeError);
    expect(CivilDate.of(2024, 2, 29).toString()).toBe('2024-02-29');
  });

  it('knows leap years and month lengths', () => {
    expect(CivilDate.daysInMonth(2024, 2)).toBe(29);
    expect(CivilDate.daysInMonth(2100, 2)).toBe(28);
    expect(CivilDate.daysInMonth(2000, 2)).toBe(29);
    expect(CivilDate.daysInMonth(2026, 4)).toBe(30);
    expect(CivilDate.daysInMonth(2026, 12)).toBe(31);
  });

  it('gives the ISO day of the week, Monday first', () => {
    expect(date('2026-12-14').dayOfWeek()).toBe(1);
    expect(date('2026-12-13').dayOfWeek()).toBe(7);
    expect(date('1970-01-01').dayOfWeek()).toBe(4);
    expect(date('0001-01-01').dayOfWeek()).toBe(1);
    expect(date('9999-12-31').dayOfWeek()).toBe(5);
  });

  it('adds days across months and years, both ways', () => {
    expect(date('2026-12-31').addDays(1).toString()).toBe('2027-01-01');
    expect(date('2024-03-01').addDays(-1).toString()).toBe('2024-02-29');
    expect(date('1970-01-01').addDays(-7).toString()).toBe('1969-12-25');
  });

  it('adds months and years, keeping the day when it can', () => {
    expect(date('2026-01-31').addMonths(1).toString()).toBe('2026-02-28');
    expect(date('2026-03-31').addMonths(-1).toString()).toBe('2026-02-28');
    expect(date('2026-12-15').addMonths(1).toString()).toBe('2027-01-15');
    expect(date('2026-01-15').addMonths(-13).toString()).toBe('2024-12-15');
    expect(date('2024-02-29').addYears(1).toString()).toBe('2025-02-28');
    expect(date('2026-05-10').withMonth(2).toString()).toBe('2026-02-10');
    expect(date('2024-02-29').withYear(2023).toString()).toBe('2023-02-28');
  });

  it('finds the start and the end of the week', () => {
    expect(date('2026-12-17').startOfWeek().toString()).toBe('2026-12-14');
    expect(date('2026-12-17').endOfWeek().toString()).toBe('2026-12-20');
    expect(date('2026-12-14').startOfWeek().toString()).toBe('2026-12-14');
  });

  it('compares and clamps', () => {
    const low = date('2000-01-01');
    const high = date('2000-12-31');
    expect(low.compare(high)).toBeLessThan(0);
    expect(high.compare(low)).toBeGreaterThan(0);
    expect(low.equals(date('2000-01-01'))).toBe(true);
    expect(date('1999-05-01').clamp(low, high).toString()).toBe('2000-01-01');
    expect(date('2001-05-01').clamp(low, high).toString()).toBe('2000-12-31');
    expect(date('2000-05-01').clamp(low, high).toString()).toBe('2000-05-01');
  });

  it('writes years before 1000 on four digits', () => {
    expect(CivilDate.of(1, 1, 1).toString()).toBe('0001-01-01');
  });
});

describe('CivilDateTime', () => {
  it('reads and writes a local date-time to the second', () => {
    const value = CivilDateTime.parse('2026-04-03T14:30:05');
    expect(value?.toString()).toBe('2026-04-03T14:30:05');
    expect(value?.hour).toBe(14);
    expect(CivilDateTime.parse('2026-04-03T14:30')?.toString()).toBe('2026-04-03T14:30:00');
  });

  it('refuses what is not a date-time', () => {
    for (const text of [
      '',
      '2026-02-30T00:00:00',
      '2026-04-03T24:00:00',
      '2026-04-03 14:30',
      'x',
    ]) {
      expect(CivilDateTime.parse(text)).toBeUndefined();
    }
  });

  it('changes its date or one part of its time, and checks the part', () => {
    const value = CivilDateTime.of(CivilDate.of(2026, 4, 3), 14, 30, 5);
    expect(value.withDate(CivilDate.of(2027, 1, 1)).toString()).toBe('2027-01-01T14:30:05');
    expect(value.withTime('hour', 0).toString()).toBe('2026-04-03T00:30:05');
    expect(value.withTime('minute', 59).toString()).toBe('2026-04-03T14:59:05');
    expect(value.withTime('second', 0).toString()).toBe('2026-04-03T14:30:00');
    expect(() => value.withTime('hour', 24)).toThrow(RangeError);
    expect(() => value.withTime('second', -1)).toThrow(RangeError);
  });

  it('reads the wall time of a JavaScript date', () => {
    const local = new Date(2026, 11, 14, 9, 5, 7);
    expect(CivilDateTime.fromLocalDate(local).toString()).toBe('2026-12-14T09:05:07');
  });
});
