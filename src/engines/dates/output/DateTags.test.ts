import { TEMPORAL_IMPLEMENTATIONS } from '../../../test-temporal';
import { DATE_TAG_PLATFORMS, DateTags, isDateTagPlatform, type TagMoment } from './DateTags';

/** ICU puts a narrow no-break space before AM / PM in some builds, a plain one in others. */
const plain = (text: string): string => text.replace(/\u202f/g, ' ');

describe.each(TEMPORAL_IMPLEMENTATIONS)('with the $name Temporal', ({ api: Temporal }) => {
  const instant = (text: string): Temporal.Instant => Temporal.Instant.from(text);
  const NOW = instant('2026-12-11T13:32:08Z');
  const PASTED = instant('2023-11-14T22:13:20Z');
  const PARIS = 'Europe/Paris';

  const at = (
    when: Temporal.Instant,
    { zone = PARIS, locale = 'fr' }: { zone?: string; locale?: 'en' | 'fr' } = {},
  ): TagMoment => ({ instant: when, now: NOW, zone, locale });

  describe('DateTags: the platforms (D-072 § 1)', () => {
    it('lists Discord, Telegram, Slack and HTML, in that order', () => {
      expect(DATE_TAG_PLATFORMS).toEqual(['discord', 'telegram', 'slack', 'html']);
      expect(isDateTagPlatform('slack')).toBe(true);
      expect(isDateTagPlatform('teams')).toBe(false);
    });

    it('writes whole seconds, rounded down, negative instants too', () => {
      const half = Temporal.Instant.fromEpochNanoseconds(1_700_000_000_900_000_000n);
      const before = Temporal.Instant.fromEpochNanoseconds(-1_500_000_000n);
      expect(DateTags.write('discord', 'f', at(half)).tag).toBe('<t:1700000000:f>');
      expect(DateTags.write('discord', 't', at(before)).tag).toBe('<t:-2:t>');
      expect(DateTags.write('telegram', 't', at(before)).tag).toMatch(/^<tg-time unix="-2" /);
      expect(DateTags.write('slack', 't', at(before)).tag).toMatch(/^<!date\^-2\^/);
    });
  });

  describe('DateTags: Discord', () => {
    it('writes the tag and its preview as before', () => {
      expect(DateTags.write('discord', 'f', at(PASTED))).toEqual({
        tag: '<t:1700000000:f>',
        preview: '14 novembre 2023 à 23:13',
      });
      expect(DateTags.write('discord', 'R', at(PASTED)).preview).toBe('il y a 3 ans');
      expect(DateTags.code('discord', 'F')).toBe('F');
    });
  });

  describe('DateTags: Telegram (Bot API 9.5, HTML mode)', () => {
    it('writes each style with the letters of the Bot API', () => {
      const codes = (['t', 'T', 'd', 'D', 'f', 'F', 'R'] as const).map((style) =>
        DateTags.code('telegram', style),
      );
      expect(codes).toEqual(['t', 'T', 'd', 'D', 'Dt', 'wDt', 'r']);
      // The format must match r|w?[dD]?[tT]? (Bot API, date-time entity formatting).
      for (const code of codes) expect(code).toMatch(/^(r|w?[dD]?[tT]?)$/);
    });

    it('writes a tg-time tag with the date as fallback text', () => {
      expect(DateTags.write('telegram', 'f', at(PASTED))).toEqual({
        tag: '<tg-time unix="1700000000" format="Dt">14 novembre 2023 à 23:13 (UTC+1)</tg-time>',
        preview: '14 novembre 2023 à 23:13',
      });
      expect(DateTags.write('telegram', 'R', at(PASTED)).preview).toBe('il y a 3 ans');
      expect(DateTags.write('telegram', 'F', at(PASTED)).preview).toBe(
        'mardi 14 novembre 2023 à 23:13',
      );
    });

    it('keeps a dated fallback for a relative tag, which would go stale', () => {
      expect(DateTags.write('telegram', 'R', at(PASTED)).tag).toBe(
        '<tg-time unix="1700000000" format="r">14 novembre 2023 à 23:13 (UTC+1)</tg-time>',
      );
    });
  });

  describe('DateTags: Telegram previews follow the Bot API examples', () => {
    it('writes d with a two-digit year, as « 17.03.22 »', () => {
      expect(DateTags.write('telegram', 'd', at(PASTED)).preview).toBe('14/11/23');
      expect(DateTags.write('telegram', 't', at(PASTED)).preview).toBe('23:13');
      expect(DateTags.write('telegram', 'T', at(PASTED)).preview).toBe('23:13:20');
      expect(DateTags.write('telegram', 'D', at(PASTED)).preview).toBe('14 novembre 2023');
    });
  });

  describe('DateTags: 32-bit timestamps (Telegram and Slack)', () => {
    const LAST = instant('2038-01-19T03:14:07Z');
    const AFTER = instant('2038-01-19T03:14:08Z');
    const FIRST = instant('1901-12-13T20:45:52Z');
    const BEFORE = instant('1901-12-13T20:45:51Z');

    it('warns outside the signed 32-bit range, on Telegram and Slack only', () => {
      for (const platform of ['telegram', 'slack'] as const) {
        expect(DateTags.write(platform, 'f', at(LAST)).warning).toBeUndefined();
        expect(DateTags.write(platform, 'f', at(FIRST)).warning).toBeUndefined();
        expect(DateTags.write(platform, 'f', at(AFTER)).warning).toBe('outside-32-bit');
        expect(DateTags.write(platform, 'f', at(BEFORE)).warning).toBe('outside-32-bit');
      }
      expect(DateTags.write('discord', 'f', at(AFTER)).warning).toBeUndefined();
      expect(DateTags.write('html', 'f', at(AFTER)).warning).toBeUndefined();
    });
  });

  describe('DateTags: Slack', () => {
    it('writes each style with Slack tokens', () => {
      expect(DateTags.code('slack', 't')).toBe('{time}');
      expect(DateTags.code('slack', 'T')).toBe('{time_secs}');
      expect(DateTags.code('slack', 'd')).toBe('{date_num}');
      expect(DateTags.code('slack', 'D')).toBe('{date}');
      expect(DateTags.code('slack', 'f')).toBe('{date_short} {time}');
      expect(DateTags.code('slack', 'F')).toBe('{date_long} {time}');
      expect(DateTags.code('slack', 'R')).toBe('{ago}');
    });

    it('writes the date tag with a fallback that names the offset', () => {
      expect(DateTags.write('slack', 'f', at(PASTED, { locale: 'en' })).tag).toMatch(
        /^<!date\^1700000000\^\{date_short\} \{time\}\|Nov(ember)? 14, 2023,? (at )?11:13[\s\u202f]PM \(UTC\+1\)>$/,
      );
      expect(DateTags.write('slack', 'd', at(PASTED)).preview).toBe('2023-11-14');
      const tenThousand = instant('+010000-01-01T12:00:00Z');
      expect(DateTags.write('slack', 'd', at(tenThousand, { zone: 'UTC' })).preview).toBe(
        '10000-01-01',
      );
      expect(
        DateTags.write('slack', 'd', at(instant('0099-01-01T12:00:00Z'), { zone: 'UTC' })).preview,
      ).toBe('0099-01-01');
      expect(DateTags.write('slack', 'D', at(PASTED)).preview).toBe('14 novembre 2023');
      expect(plain(DateTags.write('slack', 'f', at(PASTED, { locale: 'en' })).preview)).toBe(
        'Nov 14, 2023, 11:13 PM',
      );
      expect(DateTags.write('slack', 'R', at(PASTED)).preview).toBe('il y a 3 ans');
    });

    it('escapes the fallback so that it cannot break the tag', () => {
      expect(DateTags.slackText('a & b <c> | d')).toBe('a &amp; b &lt;c&gt; / d');
    });
  });

  describe('DateTags: HTML', () => {
    it('writes a time element with a UTC date-time and the full date as text', () => {
      expect(DateTags.write('html', 'f', at(PASTED))).toEqual({
        tag: '<time datetime="2023-11-14T22:13:20Z">mardi 14 novembre 2023 à 23:13:20</time>',
        preview: 'mardi 14 novembre 2023 à 23:13:20',
      });
    });

    it('writes whole seconds and years past 9999 without a sign', () => {
      const fraction = instant('2023-11-14T22:13:20.123456789Z');
      expect(DateTags.write('html', 'f', at(fraction)).tag).toMatch(
        /datetime="2023-11-14T22:13:20Z"/,
      );
      const far = instant('+275760-09-13T00:00:00Z');
      expect(DateTags.write('html', 'f', at(far, { zone: 'UTC' })).tag).toMatch(
        /^<time datetime="275760-09-13T00:00:00Z">/,
      );
    });

    it('writes the plain text before year 1, which HTML cannot say', () => {
      const old = instant('-000044-03-15T12:00:00Z');
      const written = DateTags.write('html', 'f', at(old, { zone: 'UTC' }));
      expect(written.tag).not.toMatch(/<time/);
      expect(written.tag).toMatch(/av\. J\.-C\./);
      expect(written.tag).toBe(written.preview);
      expect(written.warning).toBe('no-html-date');
      expect(
        DateTags.write('html', 'f', at(instant('0001-01-01T00:00:00Z'), { zone: 'UTC' })).warning,
      ).toBeUndefined();
    });

    it('writes a year past 9999 with no zero in front', () => {
      const tenThousand = instant('+010000-01-01T00:00:00Z');
      expect(DateTags.write('html', 'f', at(tenThousand, { zone: 'UTC' })).tag).toMatch(
        /^<time datetime="10000-01-01T00:00:00Z">/,
      );
    });

    it('escapes the text for HTML', () => {
      expect(DateTags.htmlText('a & <b> "c"')).toBe('a &amp; &lt;b&gt; "c"');
    });
  });

  describe('DateTags: the limits of Temporal', () => {
    it('writes every tag at the edges without throwing', () => {
      for (const text of ['+275760-09-13T00:00:00Z', '-271821-04-20T00:00:00Z']) {
        for (const platform of DATE_TAG_PLATFORMS) {
          for (const style of ['t', 'T', 'd', 'D', 'f', 'F', 'R'] as const) {
            for (const zone of ['UTC', 'Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
              expect(() =>
                DateTags.write(platform, style, at(instant(text), { zone })),
              ).not.toThrow();
            }
          }
        }
      }
    });
  });
});
