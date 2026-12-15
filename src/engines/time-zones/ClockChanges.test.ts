import { TEMPORAL_IMPLEMENTATIONS } from '../../test-temporal';
import { ClockChanges } from './ClockChanges';

describe.each(TEMPORAL_IMPLEMENTATIONS)(
  'ClockChanges with the $name Temporal',
  ({ api: Temporal }) => {
    const changes = new ClockChanges(Temporal);

    it('lists the clock changes of a zone in a year, in order', () => {
      expect(changes.of('Europe/Paris', 2026)).toEqual([
        {
          instant: '2026-03-29T01:00:00Z',
          before: { date: '2026-03-29', time: '02:00', offsetMinutes: 60 },
          after: { date: '2026-03-29', time: '03:00', offsetMinutes: 120 },
          shiftMinutes: 60,
        },
        {
          instant: '2026-10-25T01:00:00Z',
          before: { date: '2026-10-25', time: '03:00', offsetMinutes: 120 },
          after: { date: '2026-10-25', time: '02:00', offsetMinutes: 60 },
          shiftMinutes: -60,
        },
      ]);
    });

    it('starts the other way round south of the equator', () => {
      const sydney = changes.of('Australia/Sydney', 2026);
      expect(sydney.map((change) => change.shiftMinutes)).toEqual([-60, 60]);
      expect(sydney[0]?.after.date).toBe('2026-04-05');
    });

    it('says nothing for a zone whose clocks never change', () => {
      expect(changes.of('Asia/Tokyo', 2026)).toEqual([]);
      expect(changes.of('UTC', 2026)).toEqual([]);
    });

    it('keeps half-hour changes, and only the changes of that year', () => {
      const lordHowe = changes.of('Australia/Lord_Howe', 2026);
      expect(lordHowe.map((change) => change.shiftMinutes)).toEqual([-30, 30]);
      const year = changes.of('Europe/Paris', 2027);
      expect(year.every((change) => change.instant.startsWith('2027'))).toBe(true);
    });

    it('reads the year of the zone, not of UTC', () => {
      // Samoa skipped 30 December 2011: a change at the very end of a local year.
      expect(changes.of('Pacific/Apia', 2011).at(-1)?.after.date).toBe('2011-12-31');
    });
  },
);
