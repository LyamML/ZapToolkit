import { dayLabel } from './dayLabel';

// Friday 4 December 2026, mid-morning.
const now = new Date('2026-12-04T10:00:00');

function at(date: string): Date {
  return new Date(date);
}

describe('dayLabel', () => {
  it('says "aujourd’hui" for today', () => {
    expect(dayLabel(at('2026-12-04T08:00:00'), now)).toBe('aujourd’hui');
  });

  it('says "hier" for yesterday, even late at night', () => {
    expect(dayLabel(at('2026-12-03T23:59:00'), now)).toBe('hier');
  });

  it('names the weekday for earlier days of the current week', () => {
    expect(dayLabel(at('2026-11-30T09:00:00'), now)).toBe('lundi');
    expect(dayLabel(at('2026-12-02T09:00:00'), now)).toBe('mercredi');
  });

  it('gives day/month before this week', () => {
    expect(dayLabel(at('2026-11-28T09:00:00'), now)).toBe('28/11');
    expect(dayLabel(at('2026-11-25T09:00:00'), now)).toBe('25/11');
  });

  it('adds the year when it is not the current one', () => {
    expect(dayLabel(at('2025-11-28T09:00:00'), now)).toBe('28/11/2025');
  });

  it('says "hier" on a Monday for the Sunday before', () => {
    expect(dayLabel(at('2026-11-29T09:00:00'), at('2026-11-30T09:00:00'))).toBe('hier');
  });

  it('treats a date in the future as today', () => {
    expect(dayLabel(at('2026-12-05T09:00:00'), now)).toBe('aujourd’hui');
  });
});
