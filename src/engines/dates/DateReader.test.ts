import { TEMPORAL_IMPLEMENTATIONS } from '../../test-temporal';
import { DateReader } from './DateReader';
import type { DateErrorCode } from './DateError';
import type { ReadOptions, ReadOutcome, Reading } from './Reading';

describe.each(TEMPORAL_IMPLEMENTATIONS)('with the $name Temporal', ({ api: Temporal }) => {
  const reader = new DateReader(Temporal);

  /** "Now" of the mock-up: Friday 11 December 2026, 14:32:08 in Paris. */
  const NOW = Temporal.Instant.from('2026-12-11T13:32:08Z');

  function options(overrides: Partial<ReadOptions> = {}): ReadOptions {
    return {
      locale: 'fr',
      usRegion: false,
      unit: 'auto',
      disambiguation: 'earlier',
      zone: 'Europe/Paris',
      now: NOW,
      ...overrides,
    };
  }

  function read(text: string, overrides: Partial<ReadOptions> = {}): Reading {
    const outcome = reader.read(text, options(overrides));
    if (outcome.status !== 'ok') {
      throw new Error(`${text}: ${outcome.status === 'error' ? outcome.error.code : 'empty'}`);
    }
    return outcome.reading;
  }

  /** The instant as ISO with the offset of a zone, the easiest way to compare. */
  function at(text: string, overrides: Partial<ReadOptions> = {}, zone = 'Europe/Paris'): string {
    return read(text, overrides)
      .instant.toZonedDateTimeISO(zone)
      .toString({ timeZoneName: 'never' });
  }

  function failure(
    text: string,
    overrides: Partial<ReadOptions> = {},
  ): ReadOutcome & { status: 'error' } {
    const outcome = reader.read(text, options(overrides));
    if (outcome.status !== 'error') throw new Error(`${text} read`);
    return outcome;
  }

  function code(text: string, overrides: Partial<ReadOptions> = {}): DateErrorCode {
    return failure(text, overrides).error.code;
  }

  describe('DateReader: timestamps (spec 2.2, 2.5)', () => {
    it('reads 10, 13, 16 and 19 digits as the same instant, the unit guessed', () => {
      const cases = [
        ['1700000000', 's'],
        ['1700000000000', 'ms'],
        ['1700000000000000', 'us'],
        ['1700000000000000000', 'ns'],
      ] as const;
      for (const [text, unit] of cases) {
        const reading = read(text);
        expect(reading.instant.toString()).toBe('2023-11-14T22:13:20Z');
        expect(reading.source).toEqual({
          kind: 'timestamp',
          unit,
          guessed: true,
          digits: text.length,
        });
      }
    });

    it('switches unit at the bounds: 11 digits are seconds, 12 milliseconds', () => {
      expect(read('99999999999').source).toMatchObject({ unit: 's' });
      expect(read('100000000000').source).toMatchObject({ unit: 'ms' });
      expect(read('99999999999999').source).toMatchObject({ unit: 'ms' });
      expect(read('100000000000000').source).toMatchObject({ unit: 'us' });
      expect(read('99999999999999999').source).toMatchObject({ unit: 'us' });
      expect(read('100000000000000000').source).toMatchObject({ unit: 'ns' });
    });

    it('keeps every digit: 17 digits are 16 November 5138, exact to the microsecond', () => {
      const reading = read('99999999999999999');
      expect(reading.instant.epochNanoseconds).toBe(99_999_999_999_999_999_000n);
      expect(reading.instant.toString()).toBe('5138-11-16T09:46:39.999999Z');
    });

    it('reads -1 as the last second of 1969 (A9)', () => {
      expect(read('-1').instant.toString()).toBe('1969-12-31T23:59:59Z');
    });

    it('reads a decimal number in seconds, or in the unit forced', () => {
      expect(read('1700000000.5').instant.toString()).toBe('2023-11-14T22:13:20.5Z');
      expect(read('1700000000.5').source).toMatchObject({ unit: 's', guessed: true });
      expect(read('1700000000000.25', { unit: 'ms' }).instant.epochNanoseconds).toBe(
        1_700_000_000_000_250_000n,
      );
    });

    it('drops digits past the nanosecond, and says so', () => {
      const reading = read('1.1234567891');
      expect(reading.instant.epochNanoseconds).toBe(1_123_456_789n);
      expect(reading.notes).toEqual([{ code: 'truncated' }]);
      expect(read('1.1234567890').notes).toEqual([]);
      expect(read('5.5', { unit: 'ns' }).notes).toEqual([{ code: 'truncated' }]);
    });

    it('forces the unit (A4): ms on 1700000000 is 20 January 1970', () => {
      const reading = read('1700000000', { unit: 'ms' });
      expect(reading.instant.toString()).toBe('1970-01-20T16:13:20Z');
      expect(reading.source).toMatchObject({ unit: 'ms', guessed: false });
    });

    it('ignores spaces and underscores between digits', () => {
      expect(read('1 700 000 000').instant.toString()).toBe('2023-11-14T22:13:20Z');
      expect(read('1_700_000_000').instant.toString()).toBe('2023-11-14T22:13:20Z');
      expect(read('+1700000000').instant.toString()).toBe('2023-11-14T22:13:20Z');
    });

    it('refuses 20 digits (E4) and out of the range of Temporal (E5)', () => {
      expect(code('17000000000000000000')).toBe('too-many-digits');
      expect(code('9999999999999', { unit: 's' })).toBe('out-of-range');
      expect(read('8640000000000', { unit: 's' }).instant.toString()).toBe(
        '+275760-09-13T00:00:00Z',
      );
      expect(code('-8640000000001', { unit: 's' })).toBe('out-of-range');
    });

    it('notes a year outside 0001–9999 (E5)', () => {
      const reading = read('8640000000000', { unit: 's' });
      expect(reading.notes).toEqual([{ code: 'extended-year' }]);
      expect(read('-62200000000').notes).toEqual([{ code: 'extended-year' }]);
      expect(read('1700000000').notes).toEqual([]);
    });
  });

  describe('DateReader: Discord tags (D-069 § 2)', () => {
    it('reads <t:SECONDS> and <t:SECONDS:STYLE> in seconds, whatever the unit chosen', () => {
      const plain = read('<t:1765497600>', { unit: 'ms' });
      expect(plain.instant.toString()).toBe('2025-12-12T00:00:00Z');
      expect(plain.source).toEqual({
        kind: 'timestamp',
        unit: 's',
        guessed: false,
        digits: 10,
        discord: { style: undefined },
      });
      expect(read('<t:1765497600:R>').source).toMatchObject({ discord: { style: 'R' } });
      expect(read(' <t:-1:f> ').instant.toString()).toBe('1969-12-31T23:59:59Z');
    });

    it('refuses an unknown style and a tag too long', () => {
      expect(code('<t:1765497600:x>')).toBe('unrecognised');
      expect(code('<t:17000000000000000000:R>')).toBe('too-many-digits');
    });
  });

  describe('DateReader: ISO 8601 (spec 2.6, point 1)', () => {
    it('reads a date at midnight of the reading zone', () => {
      expect(at('2026-12-11')).toBe('2026-12-11T00:00:00+01:00');
      expect(read('2026-12-11').source).toEqual({
        kind: 'date',
        hasTime: false,
        zone: 'Europe/Paris',
      });
    });

    it('reads times with T or a space, seconds and fractions', () => {
      expect(at('2026-12-11T14:32')).toBe('2026-12-11T14:32:00+01:00');
      expect(at('2026-12-11 14:32:08')).toBe('2026-12-11T14:32:08+01:00');
      expect(read('2026-12-11T14:32:08.123456789Z').instant.epochNanoseconds % 1_000_000_000n).toBe(
        123_456_789n,
      );
    });

    it('lets a written offset win over the reading zone (A8)', () => {
      expect(read('2026-12-11T14:32:08Z').instant.toString()).toBe('2026-12-11T14:32:08Z');
      const offset = read('2026-12-11T14:32+05:00');
      expect(offset.instant.toString()).toBe('2026-12-11T09:32:00Z');
      expect(offset.source).toEqual({
        kind: 'date',
        hasTime: true,
        zone: '+05:00',
        written: 'offset',
      });
      expect(read('2026-12-11T14:32+0530').instant.toString()).toBe('2026-12-11T09:02:00Z');
      expect(read('2026-12-11T14:32 -03').instant.toString()).toBe('2026-12-11T17:32:00Z');
    });

    it('reads a zone in brackets (RFC 9557), and refuses an unknown one', () => {
      const tokyo = read('2026-12-11T14:32[Asia/Tokyo]');
      expect(tokyo.instant.toString()).toBe('2026-12-11T05:32:00Z');
      expect(tokyo.source).toMatchObject({ zone: 'Asia/Tokyo', written: 'zone' });
      // An offset that agrees with its zone: the zone is what was meant.
      expect(read('2026-12-11T14:32+01:00[Europe/Paris]').source).toMatchObject({
        zone: 'Europe/Paris',
        written: 'zone',
      });
      const unknown = failure('2026-12-11T14:32[Mars/Olympus]');
      expect(unknown.error.code).toBe('unknown-zone');
      expect(unknown.error.details).toEqual({ zone: 'Mars/Olympus' });
    });

    it('reads ISO weeks and ordinal days', () => {
      expect(at('2026-W50-5')).toBe('2026-12-11T00:00:00+01:00');
      expect(at('2026W505')).toBe('2026-12-11T00:00:00+01:00');
      expect(at('2026-W01')).toBe('2025-12-29T00:00:00+01:00');
      expect(at('2026-W53-5')).toBe('2027-01-01T00:00:00+01:00');
      expect(at('2026-345')).toBe('2026-12-11T00:00:00+01:00');
      expect(code('2025-W53')).toBe('invalid-week');
      expect(failure('2026-366').error.details).toEqual({ year: 2026, day: 366 });
      expect(at('2028-366')).toBe('2028-12-31T00:00:00+01:00');
    });

    it('reads extended years (E5)', () => {
      expect(read('+012345-01-01T00:00Z').instant.toString()).toBe('+012345-01-01T00:00:00Z');
      expect(read('-000044-03-15T12:00Z').notes).toEqual([{ code: 'extended-year' }]);
      // 9999-12-31T23:00Z in UTC, but year 10000 where it is read.
      expect(read('+010000-01-01').notes).toEqual([{ code: 'extended-year' }]);
      expect(code('+275761-01-01')).toBe('out-of-range');
    });

    it('says which part of a wrong date is wrong (E2)', () => {
      expect(failure('2026-13-01').error).toMatchObject({
        code: 'invalid-month',
        details: { month: 13 },
      });
      expect(failure('2026-02-29').error).toMatchObject({
        code: 'invalid-day',
        details: { year: 2026, month: 2, day: 29 },
      });
      expect(failure('2026-12-11T25:00').error).toMatchObject({
        code: 'invalid-time',
        details: { time: '25:00' },
      });
      expect(code('2026-12-11T14:60')).toBe('invalid-time');
      expect(code('2026-12-11T14:59:60')).toBe('invalid-time');
    });
  });

  describe('DateReader: RFC 2822 and written dates (spec 2.6, points 2 and 4)', () => {
    it('reads RFC 2822 / HTTP dates and their zones', () => {
      expect(read('Fri, 11 Dec 2026 13:32:08 GMT').instant.toString()).toBe('2026-12-11T13:32:08Z');
      expect(read('Fri, 11 Dec 2026 14:32:08 +0100').instant.toString()).toBe(
        '2026-12-11T13:32:08Z',
      );
      expect(read('11 Dec 2026 08:32:08 EST').instant.toString()).toBe('2026-12-11T13:32:08Z');
      expect(read('Fri, 11 Dec 2026 13:32:08 GMT').source).toMatchObject({ written: 'offset' });
    });

    it('reads French dates whatever the language of the page', () => {
      for (const locale of ['fr', 'en'] as const) {
        expect(at('11 décembre 2026', { locale })).toBe('2026-12-11T00:00:00+01:00');
        expect(at('vendredi 11 déc. 2026 à 14 h 30', { locale })).toBe('2026-12-11T14:30:00+01:00');
        expect(at('VENDREDI 11 DECEMBRE 2026 14h30', { locale })).toBe('2026-12-11T14:30:00+01:00');
        expect(at('1er mars 2027', { locale })).toBe('2027-03-01T00:00:00+01:00');
      }
    });

    it('reads English dates whatever the language of the page', () => {
      for (const locale of ['fr', 'en'] as const) {
        expect(at('December 11, 2026', { locale })).toBe('2026-12-11T00:00:00+01:00');
        expect(at('11 Dec 2026', { locale })).toBe('2026-12-11T00:00:00+01:00');
        expect(at('Friday, December 11th, 2026 at 2:30 PM', { locale })).toBe(
          '2026-12-11T14:30:00+01:00',
        );
      }
    });

    it('takes the current year of the reading zone when none is written', () => {
      expect(at('1er mars')).toBe('2026-03-01T00:00:00+01:00');
    });

    it('notes a weekday that does not match the date', () => {
      expect(read('lundi 11 décembre 2026').notes).toEqual([
        { code: 'weekday-mismatch', written: 1, actual: 5 },
      ]);
      expect(read('mar. 15 décembre 2026').notes).toEqual([]);
    });

    it('refuses a two-digit year and a wrong day', () => {
      expect(failure('11 déc. 26').error).toMatchObject({
        code: 'two-digit-year',
        details: { year: 2026 },
      });
      expect(failure('31 février 2026').error).toMatchObject({ code: 'invalid-day' });
    });
  });

  describe('DateReader: numeric dates and their order (spec 2.6 point 3, A3)', () => {
    it('reads 03/04/2026 as 3 April in French, offering 4 March', () => {
      const reading = read('03/04/2026 14:30');
      expect(reading.instant.toZonedDateTimeISO('Europe/Paris').toString()).toBe(
        '2026-04-03T14:30:00+02:00[Europe/Paris]',
      );
      expect(reading.instant.epochNanoseconds / 1_000_000_000n).toBe(1_775_219_400n);
      expect(reading.source).toEqual({
        kind: 'date',
        hasTime: true,
        zone: 'Europe/Paris',
        order: { used: 'day-month', reason: 'page', alternative: { month: 3, day: 4 } },
      });
    });

    it('reads month / day for en-US, day / month for en-GB', () => {
      expect(at('03/04/2026', { locale: 'en', usRegion: true })).toBe('2026-03-04T00:00:00+01:00');
      expect(at('03/04/2026', { locale: 'en', usRegion: false })).toBe('2026-04-03T00:00:00+02:00');
      // A French page reads day / month even in the US.
      expect(at('03/04/2026', { locale: 'fr', usRegion: true })).toBe('2026-04-03T00:00:00+02:00');
    });

    it('switches the order when the user asks, and offers the first one back', () => {
      const reading = read('03/04/2026', { order: 'month-day' });
      expect(reading.instant.toZonedDateTimeISO('Europe/Paris').toPlainDate().toString()).toBe(
        '2026-03-04',
      );
      expect(reading.source).toMatchObject({
        order: { used: 'month-day', reason: 'user', alternative: { month: 4, day: 3 } },
      });
    });

    it('takes the only possible reading, without a button, and says so', () => {
      expect(read('13/04/2026').source).toMatchObject({
        order: { used: 'day-month', reason: 'page' },
      });
      expect(read('13/04/2026').source).not.toHaveProperty('order.alternative');
      const us = read('04/13/2026');
      expect(us.instant.toZonedDateTimeISO('Europe/Paris').toPlainDate().toString()).toBe(
        '2026-04-13',
      );
      expect(us.source).toMatchObject({ order: { used: 'month-day', reason: 'only' } });
      expect(read('05/05/2026').source).not.toHaveProperty('order.alternative');
    });

    it('reads the separators and the times of the list', () => {
      expect(at('03-04-2026')).toBe('2026-04-03T00:00:00+02:00');
      expect(at('03.04.2026 14h30')).toBe('2026-04-03T14:30:00+02:00');
      expect(at('3/4/2026 14h')).toBe('2026-04-03T14:00:00+02:00');
      expect(at('03/04/2026 2:30 PM')).toBe('2026-04-03T14:30:00+02:00');
      expect(at('03/04/2026 12 am')).toBe('2026-04-03T00:00:00+02:00');
      expect(at('03/04/2026 12:15 p.m.')).toBe('2026-04-03T12:15:00+02:00');
      expect(at('03/04/2026, 14:30:08')).toBe('2026-04-03T14:30:08+02:00');
      expect(at('03/04/2026 à 14:30')).toBe('2026-04-03T14:30:00+02:00');
    });

    it('refuses the wrong dates (E2) and two-digit years (E3)', () => {
      expect(failure('31/02/2026').error).toMatchObject({
        code: 'invalid-day',
        details: { year: 2026, month: 2, day: 31 },
      });
      expect(code('29/02/2027')).toBe('invalid-day');
      expect(at('29/02/2028')).toBe('2028-02-29T00:00:00+01:00');
      expect(failure('13/13/2026').error).toMatchObject({
        code: 'invalid-month',
        details: { month: 13 },
      });
      expect(failure('03/04/26').error).toMatchObject({
        code: 'two-digit-year',
        details: { year: 2026 },
      });
      expect(failure('03/04/99').error).toMatchObject({ details: { year: 1999 } });
      expect(failure('03/04/2026 25:00').error).toMatchObject({
        code: 'invalid-time',
        details: { time: '25:00' },
      });
      expect(code('03/04/2026 13:00 pm')).toBe('invalid-time');
      expect(code('03/04/202')).toBe('unrecognised');
    });
  });

  describe('DateReader: changes of clocks, Europe/Paris (A6, A7)', () => {
    it('moves a time that does not exist forward by the gap, and says so', () => {
      const reading = read('2026-03-29 02:30');
      expect(reading.instant.toZonedDateTimeISO('Europe/Paris').toString()).toBe(
        '2026-03-29T03:30:00+02:00[Europe/Paris]',
      );
      expect(reading.notes).toHaveLength(1);
      const [note] = reading.notes;
      expect(note).toMatchObject({ code: 'gap', zone: 'Europe/Paris' });
      if (note?.code !== 'gap') throw new Error('no gap');
      expect(note.requested.toString()).toBe('02:30:00');
      expect(note.taken.toString()).toBe('03:30:00');
    });

    it('leaves the times around the gap alone', () => {
      expect(read('2026-03-29 01:59:59').notes).toEqual([]);
      expect(at('2026-03-29 01:59:59')).toBe('2026-03-29T01:59:59+01:00');
      expect(read('2026-03-29 03:00:00').notes).toEqual([]);
      expect(at('2026-03-29 03:00:00')).toBe('2026-03-29T03:00:00+02:00');
    });

    it('reads a time that happens twice as the first one, the second on request', () => {
      const first = read('2026-10-25 02:30');
      expect(at('2026-10-25 02:30')).toBe('2026-10-25T02:30:00+02:00');
      expect(first.notes).toEqual([
        expect.objectContaining({
          code: 'overlap',
          chosen: 'earlier',
          earlierOffset: '+02:00',
          laterOffset: '+01:00',
        }),
      ]);
      expect(at('2026-10-25 02:30', { disambiguation: 'later' })).toBe('2026-10-25T02:30:00+01:00');
      expect(read('2026-10-25 02:30', { disambiguation: 'later' }).notes[0]).toMatchObject({
        chosen: 'later',
      });
    });

    it('leaves the times around the repeated hour alone', () => {
      expect(read('2026-10-25 01:59:59').notes).toEqual([]);
      expect(read('2026-10-25 03:00:00').notes).toEqual([]);
      expect(at('2026-10-25 03:00:00')).toBe('2026-10-25T03:00:00+01:00');
      // 02:59:59 is still in the repeated hour.
      expect(read('2026-10-25 02:59:59').notes[0]).toMatchObject({ code: 'overlap' });
    });

    it('reads the timestamps on either side of both changes', () => {
      expect(at('1774746000')).toBe('2026-03-29T03:00:00+02:00');
      expect(at('1774745999')).toBe('2026-03-29T01:59:59+01:00');
      expect(at('1792890000')).toBe('2026-10-25T02:00:00+01:00');
      expect(at('1792889999')).toBe('2026-10-25T02:59:59+02:00');
    });

    it('does the same in 2027 (28 March, 31 October), and nothing in Tokyo', () => {
      expect(read('2027-03-28 02:30').notes[0]).toMatchObject({ code: 'gap' });
      expect(read('2027-10-31 02:30').notes[0]).toMatchObject({ code: 'overlap' });
      expect(read('2026-03-29 02:30', { zone: 'Asia/Tokyo' }).notes).toEqual([]);
    });

    it('keeps the wall-clock hour for « dans 1 jour » across the change: 23 hours later', () => {
      const now = Temporal.Instant.from('2026-03-28T11:00:00Z'); // 12:00 in Paris
      const reading = read('dans 1 jour', { now });
      expect(reading.instant.toZonedDateTimeISO('Europe/Paris').toString()).toBe(
        '2026-03-29T12:00:00+02:00[Europe/Paris]',
      );
      expect(now.until(reading.instant).total('hours')).toBe(23);
      const autumn = Temporal.Instant.from('2027-10-30T10:00:00Z');
      expect(autumn.until(read('in 1 day', { now: autumn }).instant).total('hours')).toBe(25);
    });
  });

  describe('DateReader: changing the reading zone (A5)', () => {
    it('keeps the instant of a timestamp and moves a date without offset', () => {
      expect(read('1700000000', { zone: 'America/New_York' }).instant.toString()).toBe(
        '2023-11-14T22:13:20Z',
      );
      expect(read('03/04/2026 14:30', { zone: 'America/New_York' }).instant.toString()).toBe(
        '2026-04-03T18:30:00Z',
      );
      expect(read('2026-04-03T14:30Z', { zone: 'America/New_York' }).instant.toString()).toBe(
        '2026-04-03T14:30:00Z',
      );
    });
  });

  describe('DateReader: relative expressions (spec 2.6 point 5)', () => {
    const instantOf = (text: string): string => at(text);

    it('reads the words of the list in French and English', () => {
      expect(instantOf('maintenant')).toBe('2026-12-11T14:32:08+01:00');
      expect(instantOf('now')).toBe('2026-12-11T14:32:08+01:00');
      expect(instantOf("aujourd'hui")).toBe('2026-12-11T00:00:00+01:00');
      expect(instantOf('Aujourd\u2019hui')).toBe('2026-12-11T00:00:00+01:00');
      expect(instantOf('today')).toBe('2026-12-11T00:00:00+01:00');
      expect(instantOf('hier')).toBe('2026-12-10T00:00:00+01:00');
      expect(instantOf('yesterday')).toBe('2026-12-10T00:00:00+01:00');
      expect(instantOf('demain')).toBe('2026-12-12T00:00:00+01:00');
      expect(instantOf('tomorrow')).toBe('2026-12-12T00:00:00+01:00');
      expect(instantOf('avant-hier')).toBe('2026-12-09T00:00:00+01:00');
      expect(instantOf('après-demain')).toBe('2026-12-13T00:00:00+01:00');
      expect(read('hier').source).toEqual({
        kind: 'relative',
        amount: -1,
        unit: 'days',
        midnight: true,
      });
      expect(read('now').source).toEqual({
        kind: 'relative',
        amount: 0,
        unit: 'seconds',
        midnight: false,
      });
    });

    it('reads « dans N », « il y a N », « N ago », « +N » and « -N » with every unit', () => {
      expect(instantOf('dans 2 semaines')).toBe('2026-12-25T14:32:08+01:00');
      expect(instantOf('in 2 weeks')).toBe('2026-12-25T14:32:08+01:00');
      expect(instantOf('il y a 3 jours')).toBe('2026-12-08T14:32:08+01:00');
      expect(instantOf('3 days ago')).toBe('2026-12-08T14:32:08+01:00');
      expect(instantOf('+2 sem')).toBe('2026-12-25T14:32:08+01:00');
      expect(instantOf('-3 j')).toBe('2026-12-08T14:32:08+01:00');
      expect(instantOf('+2sem')).toBe('2026-12-25T14:32:08+01:00');
      expect(instantOf('dans une heure')).toBe('2026-12-11T15:32:08+01:00');
      expect(instantOf('in an hour')).toBe('2026-12-11T15:32:08+01:00');
      expect(instantOf('dans 30 secondes')).toBe('2026-12-11T14:32:38+01:00');
      expect(instantOf('dans 5 min')).toBe('2026-12-11T14:37:08+01:00');
      expect(instantOf('in 1 year')).toBe('2027-12-11T14:32:08+01:00');
      expect(instantOf('il y a 2 ans')).toBe('2024-12-11T14:32:08+01:00');
      expect(instantOf('dans 3 mois')).toBe('2027-03-11T14:32:08+01:00');
      expect(instantOf('2 mo ago')).toBe('2026-10-11T14:32:08+02:00');
      expect(instantOf('-1 y')).toBe('2025-12-11T14:32:08+01:00');
      expect(read('il y a 3 jours').source).toEqual({
        kind: 'relative',
        amount: -3,
        unit: 'days',
        midnight: false,
      });
    });

    it('takes the last day of a shorter month, and says so', () => {
      const now = Temporal.Instant.from('2027-01-31T11:00:00Z');
      const reading = read('dans 1 mois', { now });
      expect(reading.instant.toZonedDateTimeISO('Europe/Paris').toPlainDate().toString()).toBe(
        '2027-02-28',
      );
      expect(reading.notes).toEqual([
        { code: 'month-end', day: 31, taken: Temporal.PlainDate.from('2027-02-28') },
      ]);
      const leap = read('dans 1 mois', { now: Temporal.Instant.from('2028-01-31T11:00:00Z') });
      expect(leap.instant.toZonedDateTimeISO('Europe/Paris').day).toBe(29);
      expect(read('dans 1 mois').notes).toEqual([]);
    });

    it('refuses what is not in the list (E6) and what leaves the range (E5)', () => {
      expect(code('mardi prochain')).toBe('unrecognised');
      expect(code('dans 2 lunes')).toBe('unrecognised');
      expect(code('dans 999999999 ans')).toBe('out-of-range');
    });
  });

  describe('DateReader: limits and safety (STRIDE)', () => {
    it('gives nothing for an empty field', () => {
      expect(reader.read('   ', options())).toEqual({ status: 'empty' });
    });

    it('refuses more than 100 characters before reading (E7)', () => {
      expect(code('1'.repeat(101))).toBe('too-long');
      expect(reader.read(`${' '.repeat(50)}1700000000${' '.repeat(40)}`, options()).status).toBe(
        'ok',
      );
    });

    it('answers at once on long and pathological texts', () => {
      const texts = [
        '1'.repeat(100_000),
        `${'1'.repeat(99)}a`,
        `${'1 '.repeat(49)}a`,
        `${'dans '.repeat(19)}x`,
        `03/04/2026 ${'1'.repeat(80)}`,
        `11 ${'d'.repeat(90)}`,
        `<t:${'1'.repeat(95)}`,
      ];
      for (const text of texts) {
        // The best of five runs: a busy machine slows one run, a backtracking expression all.
        let best = Infinity;
        for (let run = 0; run < 5; run += 1) {
          const start = performance.now();
          reader.read(text, options());
          best = Math.min(best, performance.now() - start);
        }
        expect(best).toBeLessThan(5);
      }
    });

    it('reads markup as plain unrecognised text', () => {
      expect(code('<img src=x onerror=alert(1)>')).toBe('unrecognised');
      expect(code('<script>alert(1)</script>')).toBe('unrecognised');
      expect(code('bonjour')).toBe('unrecognised');
    });
  });

  describe('DateReader: review fixes', () => {
    it('reads no word of Object.prototype as « maintenant » (prototype keys)', () => {
      for (const word of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf']) {
        expect(code(word)).toBe('unrecognised');
      }
    });

    it('refuses an offset that contradicts its zone, as RFC 9557 (6)', () => {
      expect(code('2026-12-11T14:00+05:00[Europe/Paris]')).toBe('offset-mismatch');
      expect(failure('2026-12-11T14:00+05:00[Europe/Paris]').error.details).toEqual({
        offset: '+05:00',
        zone: 'Europe/Paris',
      });
      expect(code('2026-12-11T14:00+05:00[Foo/Bar]')).toBe('unknown-zone');
      // An offset that agrees, or Z, keeps the zone.
      expect(at('2026-12-11T14:00+01:00[Europe/Paris]')).toBe('2026-12-11T14:00:00+01:00');
      expect(at('2026-12-11T13:00Z[Europe/Paris]')).toBe('2026-12-11T14:00:00+01:00');
      expect(read('2026-12-11T13:00Z[Europe/Paris]').source).toMatchObject({
        zone: 'Europe/Paris',
        written: 'zone',
      });
    });

    it('reads the critical flag and the calendar annotation (6)', () => {
      expect(at('2026-12-11T14:00[!Europe/Paris]')).toBe('2026-12-11T14:00:00+01:00');
      expect(read('2026-12-11T14:00[Europe/Paris][u-ca=iso8601]').notes).toEqual([]);
      const hebrew = read('2026-12-11T14:00[Europe/Paris][u-ca=hebrew]');
      expect(hebrew.instant.toString()).toBe('2026-12-11T13:00:00Z');
      expect(hebrew.notes).toEqual([{ code: 'calendar-ignored', calendar: 'hebrew' }]);
      expect(read('2026-12-11[u-ca=japanese]').notes).toEqual([
        { code: 'calendar-ignored', calendar: 'japanese' },
      ]);
      expect(at('2026-12-11T14:00[Europe/Paris][foo=bar]')).toBe('2026-12-11T14:00:00+01:00');
      expect(code('2026-12-11T14:00[Europe/Paris][!foo=bar]')).toBe('unrecognised');
    });

    it('refuses the year -000000 (6)', () => {
      expect(code('-000000-01-01')).toBe('unrecognised');
    });

    it('reads grouped digits in threes only (7)', () => {
      expect(read('1 700 000 000').instant.toString()).toBe('2023-11-14T22:13:20Z');
      expect(read('1_700_000_000').instant.toString()).toBe('2023-11-14T22:13:20Z');
      expect(code('2026 12 11')).toBe('unrecognised');
      expect(code('17 00 000 000')).toBe('unrecognised');
    });

    it('guesses the unit from the whole part of a decimal timestamp (8)', () => {
      const reading = read('1700000000000.5');
      expect(reading.source).toMatchObject({ kind: 'timestamp', unit: 'ms', digits: 13 });
      expect(reading.instant.toString()).toBe('2023-11-14T22:13:20.0005Z');
    });

    it('refuses an offset that cannot be (9)', () => {
      expect(code('2026-12-11T14:00+99:99')).toBe('invalid-offset');
      expect(failure('2026-12-11T14:00+2500').error.details).toEqual({ offset: '+2500' });
      expect(code('11 Dec 2026 14:00 +2500')).toBe('invalid-offset');
    });

    it('cuts ISO fractions past the nanosecond, with a note (9)', () => {
      const reading = read('2026-12-11T14:00:00.1234567891Z');
      expect(reading.instant.toString()).toBe('2026-12-11T14:00:00.123456789Z');
      expect(reading.notes).toEqual([{ code: 'truncated' }]);
      expect(read('2026-12-11T14:00:00.1234567890Z').notes).toEqual([]);
    });

    it('reads Discord tags as Discord writes them only (9)', () => {
      expect(code('<T:1765497600>')).toBe('unrecognised');
      expect(code('<t:+1765497600>')).toBe('unrecognised');
      expect(code('<t:1765497600:r>')).toBe('unrecognised');
      expect(read('<t:-1765497600:R>').instant.toString()).toBe('1914-01-21T00:00:00Z');
    });

    it('counts relative expressions from the whole second (12)', () => {
      const now = Temporal.Instant.from('2026-12-11T13:32:08.123456789Z');
      expect(read('maintenant', { now }).instant.toString()).toBe('2026-12-11T13:32:08Z');
      expect(read('now', { now }).instant.toString()).toBe('2026-12-11T13:32:08Z');
      expect(read('dans 2 semaines', { now }).instant.toString()).toBe('2026-12-25T13:32:08Z');
      expect(read('+1 mois', { now }).instant.toString()).toBe('2027-01-11T13:32:08Z');
    });

    it('reads a time alone as today at that time, in the reading zone (15)', () => {
      const reading = read('14:30');
      expect(at('14:30')).toBe('2026-12-11T14:30:00+01:00');
      expect(reading.source).toEqual({
        kind: 'date',
        hasTime: true,
        zone: 'Europe/Paris',
        timeOnly: true,
      });
      expect(at('9h', { zone: 'Asia/Tokyo' }, 'Asia/Tokyo')).toBe('2026-12-11T09:00:00+09:00');
      expect(at('2:30 pm')).toBe('2026-12-11T14:30:00+01:00');
      expect(code('25:00')).toBe('invalid-time');
      expect(failure('25:00').error.details).toEqual({ time: '25:00' });
    });
  });
});
