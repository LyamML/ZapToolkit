import { TEMPORAL_IMPLEMENTATIONS } from '../../test-temporal';
import { ZoneClock } from './ZoneClock';

describe.each(TEMPORAL_IMPLEMENTATIONS)(
  'ZoneClock with the $name Temporal',
  ({ api: Temporal }) => {
    const clock = new ZoneClock(Temporal);

    function instantOf(date: string, time: string, zone: string): Temporal.Instant {
      const placed = clock.place(date, time, zone);
      if (placed.status !== 'ok') throw new Error(`${date} ${time}: ${placed.status}`);
      return placed.instant;
    }

    describe('placing a wall-clock time in a zone', () => {
      it('gives the instant of a date and time read in a zone', () => {
        expect(instantOf('2026-12-11', '14:30', 'Europe/Paris').toString()).toBe(
          '2026-12-11T13:30:00Z',
        );
        expect(instantOf('2026-07-01', '14:30', 'Europe/Paris').toString()).toBe(
          '2026-07-01T12:30:00Z',
        );
        expect(instantOf('2026-12-11', '14:30', 'Asia/Kolkata').toString()).toBe(
          '2026-12-11T09:00:00Z',
        );
      });

      it('says when clocks skip that time, and takes it after the gap', () => {
        const placed = clock.place('2026-03-29', '02:30', 'Europe/Paris');
        expect(placed).toMatchObject({ status: 'ok', note: 'gap' });
        if (placed.status === 'ok') expect(placed.instant.toString()).toBe('2026-03-29T01:30:00Z');
      });

      it('says when clocks repeat that time, and takes its first time', () => {
        const placed = clock.place('2026-10-25', '02:30', 'Europe/Paris');
        expect(placed).toMatchObject({ status: 'ok', note: 'overlap' });
        if (placed.status === 'ok') expect(placed.instant.toString()).toBe('2026-10-25T00:30:00Z');
      });

      it('has no note for an ordinary time', () => {
        const placed = clock.place('2026-12-11', '14:30', 'Europe/Paris');
        expect(placed).toMatchObject({ status: 'ok', note: undefined });
      });

      it('refuses what is not a date and a time, or lies outside the years it knows', () => {
        expect(clock.place('', '14:30', 'Europe/Paris').status).toBe('invalid');
        expect(clock.place('2026-12-11', '', 'Europe/Paris').status).toBe('invalid');
        expect(clock.place('2026-02-30', '14:30', 'Europe/Paris').status).toBe('invalid');
        expect(clock.place('2026-12-11', '24:10', 'Europe/Paris').status).toBe('invalid');
        expect(clock.place('0500-01-01', '10:00', 'Europe/Paris').status).toBe('out-of-range');
        expect(clock.place('275760-09-13', '10:00', 'UTC').status).toBe('out-of-range');
      });
    });
    describe('what the clock of a zone says', () => {
      const paris = Temporal.Instant.from('2026-12-11T13:30:00Z');

      it('gives the local date and time, offset and day shift against the reference zone', () => {
        const tokyo = clock.moment(paris, 'Asia/Tokyo', 'Europe/Paris');
        expect(tokyo).toMatchObject({
          zone: 'Asia/Tokyo',
          date: '2026-12-11',
          time: '22:30:00',
          offset: '+09:00',
          offsetMinutes: 540,
          dayShift: 0,
        });
        const sydney = clock.moment(paris, 'Australia/Sydney', 'Europe/Paris');
        expect(sydney).toMatchObject({ date: '2026-12-12', time: '00:30:00', dayShift: 1 });
        const la = clock.moment(
          Temporal.Instant.from('2026-12-11T01:30:00Z'),
          'America/Los_Angeles',
          'Europe/Paris',
        );
        expect(la).toMatchObject({
          date: '2026-12-10',
          time: '17:30:00',
          offsetMinutes: -480,
          dayShift: -1,
        });
      });

      it('counts the day shift in calendar days, over a month end', () => {
        const edge = Temporal.Instant.from('2026-12-31T23:30:00Z');
        expect(clock.moment(edge, 'Asia/Tokyo', 'UTC')).toMatchObject({
          date: '2027-01-01',
          dayShift: 1,
        });
      });

      it('flags the summer time of a zone, in either hemisphere', () => {
        const july = Temporal.Instant.from('2026-07-01T12:00:00Z');
        expect(clock.moment(july, 'Europe/Paris', 'UTC').dst).toBe(true);
        expect(clock.moment(paris, 'Europe/Paris', 'UTC').dst).toBe(false);
        expect(clock.moment(july, 'Australia/Sydney', 'UTC').dst).toBe(false);
        expect(clock.moment(paris, 'Australia/Sydney', 'UTC').dst).toBe(true);
        expect(clock.moment(july, 'Asia/Tokyo', 'UTC').dst).toBe(false);
        expect(clock.moment(july, 'UTC', 'UTC').dst).toBe(false);
      });

      it('gives the usual abbreviation, or none where zones only have an offset', () => {
        const july = Temporal.Instant.from('2026-07-01T12:00:00Z');
        expect(clock.moment(paris, 'Europe/Paris', 'UTC').abbreviation).toBe('CET');
        expect(clock.moment(july, 'Europe/Paris', 'UTC').abbreviation).toBe('CEST');
        expect(clock.moment(paris, 'America/New_York', 'UTC').abbreviation).toBe('EST');
        expect(clock.moment(paris, 'UTC', 'UTC').abbreviation).toBe('UTC');
        expect(clock.moment(paris, 'Asia/Kolkata', 'UTC').abbreviation).toBe('IST');
        expect(clock.moment(paris, 'Asia/Tokyo', 'UTC').abbreviation).toBeUndefined();
      });
    });
  },
);
