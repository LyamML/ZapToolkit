import { DateFormats } from './DateFormats';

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
    expect(DateFormats.full(PASTED, PARIS, 'en')).toBe('Tuesday, November 14, 2023 at 11:13:20 PM');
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
    expect(DateFormats.discordPreview(old, 'd', ARRIVAL, 'UTC', 'en')).toMatch(/BC/);
    expect(DateFormats.discordPreview(old, 't', ARRIVAL, 'UTC', 'en')).toMatch(/12:00/);
    expect(DateFormats.discordPreview(old, 'D', ARRIVAL, 'UTC', 'fr')).toMatch(/mars/);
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
    expect(DateFormats.isoUtc(instant('+012345-01-01T00:00:00Z'))).toBe('+012345-01-01T00:00:00Z');
    expect(DateFormats.isoUtc(instant('2026-12-11T13:32:08.25Z'))).toBe('2026-12-11T13:32:08.25Z');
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
    expect(DateFormats.isoWeek(instant('+012345-06-01T00:00:00Z'), 'UTC').code).toMatch(/^12345-W/);
  });

  it('gives the parts of « Lu comme », seconds only when there are some', () => {
    expect(DateFormats.readingParts(TYPED, PARIS, 'fr')).toEqual({
      date: 'vendredi 3 avril 2026',
      time: '14:30',
    });
    expect(DateFormats.readingParts(ARRIVAL, PARIS, 'fr').time).toBe('14:32:08');
    expect(DateFormats.readingParts(TYPED, PARIS, 'en')).toEqual({
      date: 'Friday, April 3, 2026',
      time: '2:30 PM',
    });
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
    expect(DateFormats.discordTag(PASTED, 'f')).toBe('<t:1700000000:f>');
    expect(DateFormats.discordTag(PASTED, 'R')).toBe('<t:1700000000:R>');
    const half = Temporal.Instant.fromEpochNanoseconds(1_700_000_000_900_000_000n);
    expect(DateFormats.discordTag(half, 'f')).toBe('<t:1700000000:f>');
    const before = Temporal.Instant.fromEpochNanoseconds(-1_500_000_000n);
    expect(DateFormats.discordTag(before, 't')).toBe('<t:-2:t>');
    expect(DateFormats.discordTag(instant('1969-12-31T23:59:59Z'), 't')).toBe('<t:-1:t>');
  });

  it('previews each style in the language and zone of the page', () => {
    const preview = (style: 't' | 'T' | 'd' | 'D' | 'f' | 'F' | 'R'): string =>
      DateFormats.discordPreview(PASTED, style, ARRIVAL, PARIS, 'fr');
    expect(preview('t')).toBe('23:13');
    expect(preview('T')).toBe('23:13:20');
    expect(preview('d')).toBe('14/11/2023');
    expect(preview('D')).toBe('14 novembre 2023');
    expect(preview('f')).toBe('14 novembre 2023 à 23:13');
    expect(preview('F')).toBe('mardi 14 novembre 2023 à 23:13');
    expect(preview('R')).toBe('il y a 3 ans');
    expect(DateFormats.discordPreview(PASTED, 'f', ARRIVAL, PARIS, 'en')).toBe(
      'November 14, 2023 at 11:13 PM',
    );
  });
});
