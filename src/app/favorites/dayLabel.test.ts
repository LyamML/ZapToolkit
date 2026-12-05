import { dayLabel } from './dayLabel';

// Friday 4 December 2026, mid-morning.
const now = new Date('2026-12-04T10:00:00');

function at(date: string): Date {
  return new Date(date);
}

describe('dayLabel', () => {
  it('says "today" for today', () => {
    expect(dayLabel(at('2026-12-04T08:00:00'), now, 'en')).toBe('today');
    expect(dayLabel(at('2026-12-04T08:00:00'), now, 'fr')).toBe('aujourd’hui');
  });

  it('says "yesterday" for yesterday, even late at night', () => {
    expect(dayLabel(at('2026-12-03T23:59:00'), now, 'en')).toBe('yesterday');
    expect(dayLabel(at('2026-12-03T23:59:00'), now, 'fr')).toBe('hier');
  });

  it('names the weekday for earlier days of the current week', () => {
    expect(dayLabel(at('2026-11-30T09:00:00'), now, 'en')).toBe('Monday');
    expect(dayLabel(at('2026-12-02T09:00:00'), now, 'en')).toBe('Wednesday');
    expect(dayLabel(at('2026-11-30T09:00:00'), now, 'fr')).toBe('lundi');
    expect(dayLabel(at('2026-12-02T09:00:00'), now, 'fr')).toBe('mercredi');
  });

  it('gives the day and month before this week, in the order of the language', () => {
    expect(dayLabel(at('2026-11-28T09:00:00'), now, 'en')).toBe('11/28');
    expect(dayLabel(at('2026-11-28T09:00:00'), now, 'fr')).toBe('28/11');
    expect(dayLabel(at('2026-11-25T09:00:00'), now, 'fr')).toBe('25/11');
  });

  it('adds the year when it is not the current one', () => {
    expect(dayLabel(at('2025-11-28T09:00:00'), now, 'en')).toBe('11/28/2025');
    expect(dayLabel(at('2025-11-28T09:00:00'), now, 'fr')).toBe('28/11/2025');
  });

  it('says "yesterday" on a Monday for the Sunday before', () => {
    expect(dayLabel(at('2026-11-29T09:00:00'), at('2026-11-30T09:00:00'), 'en')).toBe('yesterday');
  });

  it('treats a date in the future as today', () => {
    expect(dayLabel(at('2026-12-05T09:00:00'), now, 'en')).toBe('today');
  });
});
