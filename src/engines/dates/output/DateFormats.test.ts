import { TEMPORAL_IMPLEMENTATIONS } from '../../../test-temporal';
import { DateFormats } from './DateFormats';
import { DateTags } from './DateTags';

/** ICU puts a narrow no-break space before AM / PM in some builds, a plain one in others. */
const plain = (text: string): string => text.replace(/\u202f/g, ' ');

describe.each(TEMPORAL_IMPLEMENTATIONS)('with the $name Temporal', ({ api: Temporal }) => {
  const instant = (text: string): Temporal.Instant => Temporal.Instant.from(text);

  /** The three instants of the mock-up: arrival, a pasted timestamp, a typed date. */
  const ARRIVAL = instant('2026-12-11T13:32:08Z');
  const PASTED = instant('2023-11-14T22:13:20Z');
  const TYPED = instant('2026-04-03T12:30:00Z');
  const PARIS = 'Europe/Paris';

  describe('DateFormats: the lines of the results (spec 2.4)', () => {
    it('writes the full date in the language of the page', () => {
      expect(DateFormats.full(ARRIVAL, PARIS, 'fr')).toBe('vendredi 11 décembre 2026 à 14:32:08');
      expect(DateFormats.full(PASTED, PARIS, 'fr')).toBe('mardi 14 novembre 2023 à 23:13:20');
      expect(DateFormats.full(TYPED, PARIS, 'fr')).toBe('vendredi 3 avril 2026 à 14:30:00');
      expect(plain(DateFormats.full(PASTED, PARIS, 'en'))).toBe(
        'Tuesday, November 14, 2023 at 11:13:20 PM',
      );
    });

    it('writes the full date with a short time, for a relative expression', () => {
      expect(DateFormats.fullShort(instant('2026-12-25T13:32:08Z'), PARIS, 'fr')).toBe(
        'vendredi 25 décembre 2026 à 14:32',
      );
      expect(DateFormats.fullShort(instant('-000044-03-15T12:00:00Z'), 'UTC', 'fr')).toMatch(
        /av\. J\.-C\./,
      );
    });

    it('writes the era before year 1', () => {
      const old = instant('-000044-03-15T12:00:00Z');
      expect(DateFormats.full(old, 'UTC', 'fr')).toMatch(/av\. J\.-C\./);
      expect(DateFormats.full(old, 'UTC', 'en')).toMatch(/BC/);
      expect(DateFormats.readingParts(old, 'UTC', 'en').date).toMatch(/BC/);
      expect(
        DateTags.write('discord', 'd', { instant: old, now: ARRIVAL, zone: 'UTC', locale: 'en' })
          .preview,
      ).toMatch(/BC/);
      expect(
        DateTags.write('discord', 't', { instant: old, now: ARRIVAL, zone: 'UTC', locale: 'en' })
          .preview,
      ).toMatch(/12:00/);
      expect(
        DateTags.write('discord', 'D', { instant: old, now: ARRIVAL, zone: 'UTC', locale: 'fr' })
          .preview,
      ).toMatch(/mars/);
    });

    it('writes the timestamps, with decimals only when there are some', () => {
      expect(DateFormats.seconds(ARRIVAL)).toBe('1796995928');
      expect(DateFormats.milliseconds(ARRIVAL)).toBe('1796995928000');
      const half = Temporal.Instant.fromEpochNanoseconds(1_700_000_000_500_000_000n);
      expect(DateFormats.seconds(half)).toBe('1700000000.5');
      expect(DateFormats.milliseconds(half)).toBe('1700000000500');
      const fine = Temporal.Instant.fromEpochNanoseconds(1_700_000_000_000_000_001n);
      expect(DateFormats.milliseconds(fine)).toBe('1700000000000.000001');
      const negative = Temporal.Instant.fromEpochNanoseconds(-1_500_000_000n);
      expect(DateFormats.seconds(negative)).toBe('-1.5');
      expect(DateFormats.seconds(instant('1969-12-31T23:59:59Z'))).toBe('-1');
    });

    it('writes ISO 8601 in UTC and with the offset of the zone', () => {
      expect(DateFormats.isoUtc(ARRIVAL)).toBe('2026-12-11T13:32:08Z');
      expect(DateFormats.isoOffset(ARRIVAL, PARIS)).toBe('2026-12-11T14:32:08+01:00');
      expect(DateFormats.isoOffset(TYPED, PARIS)).toBe('2026-04-03T14:30:00+02:00');
      expect(DateFormats.isoUtc(instant('+012345-01-01T00:00:00Z'))).toBe(
        '+012345-01-01T00:00:00Z',
      );
      expect(DateFormats.isoUtc(instant('2026-12-11T13:32:08.25Z'))).toBe(
        '2026-12-11T13:32:08.25Z',
      );
    });

    it('writes RFC 2822 in English, whatever the page', () => {
      expect(DateFormats.rfc2822(ARRIVAL)).toBe('Fri, 11 Dec 2026 13:32:08 GMT');
      expect(DateFormats.rfc2822(TYPED)).toBe('Fri, 03 Apr 2026 12:30:00 GMT');
      expect(DateFormats.rfc2822(instant('0099-01-01T00:00:00Z'))).toBe(
        'Thu, 01 Jan 0099 00:00:00 GMT',
      );
      expect(DateFormats.rfc2822(instant('-000001-01-01T00:00:00Z'))).toMatch(/ -1 00:00:00 GMT$/);
    });

    it('writes the relative time with the largest unit, singular and plural', () => {
      const rel = (target: string, locale: 'en' | 'fr' = 'fr'): string =>
        DateFormats.relative(instant(target), ARRIVAL, PARIS, locale);
      expect(rel('2026-12-11T13:32:08Z')).toBe('maintenant');
      expect(rel('2026-12-11T13:32:08Z', 'en')).toBe('now');
      expect(rel('2023-11-14T22:13:20Z')).toBe('il y a 3 ans');
      expect(rel('2026-04-03T12:30:00Z')).toBe('il y a 8 mois');
      expect(rel('2026-12-25T13:32:08Z')).toBe('dans 2 semaines');
      expect(rel('2026-12-12T13:32:08Z')).toBe('dans 1 jour');
      expect(rel('2026-12-11T13:33:08Z')).toBe('dans 1 minute');
      expect(rel('2026-12-11T11:32:08Z')).toBe('il y a 2 heures');
      expect(rel('2026-12-11T13:32:05Z', 'en')).toBe('3 seconds ago');
      expect(rel('2027-12-11T13:32:08Z', 'en')).toBe('in 1 year');
    });

    it('writes the words of a relative expression as read', () => {
      expect(DateFormats.relativeWords(2, 'weeks', false, 'fr')).toBe('dans 2 semaines');
      expect(DateFormats.relativeWords(-3, 'days', false, 'en')).toBe('3 days ago');
      expect(DateFormats.relativeWords(-1, 'days', true, 'fr')).toBe('hier');
      expect(DateFormats.relativeWords(0, 'seconds', false, 'fr')).toBe('maintenant');
    });

    it('gives the ISO week and the day of the year, across years', () => {
      expect(DateFormats.isoWeek(ARRIVAL, PARIS)).toEqual({
        week: 50,
        dayOfYear: 345,
        code: '2026-W50-5',
      });
      expect(DateFormats.isoWeek(instant('2027-01-01T12:00:00Z'), PARIS)).toEqual({
        week: 53,
        dayOfYear: 1,
        code: '2026-W53-5',
      });
      expect(DateFormats.isoWeek(instant('2025-12-29T12:00:00Z'), PARIS)).toEqual({
        week: 1,
        dayOfYear: 363,
        code: '2026-W01-1',
      });
      expect(DateFormats.isoWeek(instant('+012345-06-01T00:00:00Z'), 'UTC').code).toMatch(
        /^12345-W/,
      );
    });

    it('gives the parts of « Lu comme », seconds only when there are some', () => {
      expect(DateFormats.readingParts(TYPED, PARIS, 'fr')).toEqual({
        date: 'vendredi 3 avril 2026',
        time: '14:30',
      });
      expect(DateFormats.readingParts(ARRIVAL, PARIS, 'fr').time).toBe('14:32:08');
      const english = DateFormats.readingParts(TYPED, PARIS, 'en');
      expect({ ...english, time: plain(english.time) }).toEqual({
        date: 'Friday, April 3, 2026',
        time: '2:30 PM',
      });
    });

    it('gives the clock and the day of a zone, for a list of zones', () => {
      expect(DateFormats.clock(PASTED, 'Asia/Tokyo', 'fr', false)).toBe('07:13');
      expect(DateFormats.clock(PASTED, 'Asia/Tokyo', 'fr', true)).toBe('07:13:20');
      expect(plain(DateFormats.clock(PASTED, PARIS, 'en', false))).toBe('11:13 PM');
      expect(DateFormats.day(PASTED, 'Asia/Tokyo', 'fr')).toBe('mer. 15 nov.');
      expect(DateFormats.day(PASTED, PARIS, 'en')).toBe('Tue, Nov 14');
      expect(DateFormats.day(instant('2026-05-01T00:30:00Z'), PARIS, 'fr')).toBe('ven. 1er mai');
    });

    it('gives the short line of another zone and its offset', () => {
      expect(DateFormats.short(PASTED, PARIS, 'fr')).toBe('mar. 14 nov. 2023, 23:13:20');
      expect(DateFormats.short(PASTED, 'Asia/Tokyo', 'fr')).toBe('mer. 15 nov. 2023, 07:13:20');
      expect(DateFormats.offsetAt(PASTED, 'America/New_York')).toBe('-05:00');
      expect(DateFormats.utcOffset('+01:00')).toBe('UTC+1');
      expect(DateFormats.utcOffset('-05:00')).toBe('UTC\u22125');
      expect(DateFormats.utcOffset('+00:00')).toBe('UTC+0');
      expect(DateFormats.utcOffset('+05:30')).toBe('UTC+5:30');
      expect(DateFormats.utcOffset('+00:09:21')).toBe('UTC+0:09:21');
    });
  });

  describe('DateFormats: Discord (D-069 § 2)', () => {
    it('writes the tag in whole seconds, rounded down', () => {
      expect(
        DateTags.write('discord', 'f', { instant: PASTED, now: ARRIVAL, zone: PARIS, locale: 'fr' })
          .tag,
      ).toBe('<t:1700000000:f>');
      expect(
        DateTags.write('discord', 'R', { instant: PASTED, now: ARRIVAL, zone: PARIS, locale: 'fr' })
          .tag,
      ).toBe('<t:1700000000:R>');
      const half = Temporal.Instant.fromEpochNanoseconds(1_700_000_000_900_000_000n);
      expect(
        DateTags.write('discord', 'f', { instant: half, now: ARRIVAL, zone: PARIS, locale: 'fr' })
          .tag,
      ).toBe('<t:1700000000:f>');
      const before = Temporal.Instant.fromEpochNanoseconds(-1_500_000_000n);
      expect(
        DateTags.write('discord', 't', { instant: before, now: ARRIVAL, zone: PARIS, locale: 'fr' })
          .tag,
      ).toBe('<t:-2:t>');
      expect(
        DateTags.write('discord', 't', {
          instant: instant('1969-12-31T23:59:59Z'),
          now: ARRIVAL,
          zone: PARIS,
          locale: 'fr',
        }).tag,
      ).toBe('<t:-1:t>');
    });

    it('previews each style in the language and zone of the page', () => {
      const preview = (style: 't' | 'T' | 'd' | 'D' | 'f' | 'F' | 'R'): string =>
        DateTags.write('discord', style, {
          instant: PASTED,
          now: ARRIVAL,
          zone: PARIS,
          locale: 'fr',
        }).preview;
      expect(preview('t')).toBe('23:13');
      expect(preview('T')).toBe('23:13:20');
      expect(preview('d')).toBe('14/11/2023');
      expect(preview('D')).toBe('14 novembre 2023');
      expect(preview('f')).toBe('14 novembre 2023 à 23:13');
      expect(preview('F')).toBe('mardi 14 novembre 2023 à 23:13');
      expect(preview('R')).toBe('il y a 3 ans');
      expect(
        plain(
          DateTags.write('discord', 'f', {
            instant: PASTED,
            now: ARRIVAL,
            zone: PARIS,
            locale: 'en',
          }).preview,
        ),
      ).toBe('November 14, 2023 at 11:13 PM');
    });
  });

  describe('DateFormats: relative line of a relative expression (review, 12)', () => {
    it('counts from the same whole second as the expression it shows', () => {
      const now = instant('2026-12-11T13:32:08.640Z');
      const target = instant('2026-12-25T13:32:08Z');
      expect(DateFormats.relative(target, now, PARIS, 'fr')).toBe('dans 2 semaines');
    });
  });

  describe('DateFormats: the limits of Temporal (review, 1 and 5)', () => {
    const EDGES = [
      '+275760-09-13T00:00:00Z',
      '-271821-04-20T00:00:00Z',
      '-271821-04-19T23:59:59Z',
      '-271821-04-20T00:00:00.000000001Z',
    ].map((text) => (text.startsWith('-271821-04-19') ? undefined : instant(text)));
    const NOW = ARRIVAL;

    it('writes every line at the edges of Temporal without throwing', () => {
      for (const at of EDGES) {
        if (at === undefined) continue;
        for (const zone of ['UTC', PARIS, 'Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
          for (const locale of ['fr', 'en'] as const) {
            expect(() => {
              DateFormats.full(at, zone, locale);
              DateFormats.relative(at, NOW, zone, locale);
              DateFormats.relative(NOW, at, zone, locale);
              DateFormats.isoOffset(at, zone);
              DateFormats.isoWeek(at, zone);
              DateFormats.short(at, zone, locale);
              DateFormats.readingParts(at, zone, locale);
              for (const style of ['t', 'T', 'd', 'D', 'f', 'F', 'R'] as const) {
                DateTags.write('discord', style, {
                  instant: at,
                  now: NOW,
                  zone: zone,
                  locale: locale,
                });
              }
            }).not.toThrow();
          }
        }
      }
    });

    it('still says how far the edges are', () => {
      const last = instant('+275760-09-13T00:00:00Z');
      expect(DateFormats.relative(last, NOW, PARIS, 'fr')).toMatch(/^dans 273\s733 ans$/);
      const first = instant('-271821-04-20T00:00:00Z');
      expect(DateFormats.relative(first, NOW, PARIS, 'en')).toBe('273,847 years ago');
    });

    it('writes no era in front of a time alone', () => {
      const old = instant('-000044-03-15T12:00:00Z');
      expect(
        DateTags.write('discord', 't', { instant: old, now: NOW, zone: 'UTC', locale: 'fr' })
          .preview,
      ).toBe('12:00');
      expect(
        DateTags.write('discord', 'T', { instant: old, now: NOW, zone: 'UTC', locale: 'fr' })
          .preview,
      ).toBe('12:00:00');
      expect(DateFormats.readingParts(old, 'UTC', 'fr').time).toBe('12:00');
      expect(
        DateTags.write('discord', 'D', { instant: old, now: NOW, zone: 'UTC', locale: 'fr' })
          .preview,
      ).toMatch(/av\. J\.-C\./);
    });
  });

  describe('DateFormats: details of the review (16)', () => {
    const MAY_FIRST = instant('2026-05-01T00:30:00Z');

    it('writes « 1er » for the first of the month in French', () => {
      expect(DateFormats.full(MAY_FIRST, PARIS, 'fr')).toBe('vendredi 1er mai 2026 à 02:30:00');
      expect(DateFormats.short(MAY_FIRST, PARIS, 'fr')).toMatch(/^ven\. 1er mai 2026/);
      expect(DateFormats.readingParts(MAY_FIRST, PARIS, 'fr').date).toBe('vendredi 1er mai 2026');
      expect(DateFormats.full(MAY_FIRST, PARIS, 'en')).toMatch(/May 1, 2026/);
      expect(DateFormats.full(instant('2026-05-11T00:30:00Z'), PARIS, 'fr')).toMatch(/ 11 mai /);
    });

    it('writes no leading zero on an English hour', () => {
      expect(DateFormats.short(MAY_FIRST, PARIS, 'en')).toMatch(/, 2:30:00\sAM$/);
      expect(DateFormats.short(MAY_FIRST, PARIS, 'fr')).toMatch(/, 02:30:00$/);
    });

    it('writes « 00:00:00 » before year 1 in French', () => {
      const old = instant('-000044-03-01T00:00:00Z');
      expect(DateFormats.full(old, 'UTC', 'fr')).toMatch(/av\. J\.-C\. à 00:00:00$/);
    });
  });
});
