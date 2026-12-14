import { DISCORD_STYLES, isDiscordStyle, type DateLocale, type DiscordStyle } from '../Reading';
import { DateFormats } from './DateFormats';

/**
 * The « Intégrations » of the converter (D-072 § 1): a date tag for Discord, Telegram,
 * Slack, or an HTML `<time>` element. Pure: the instant, "now", the zone and the language
 * in, the tag and what the platform will show out.
 */

export const DATE_TAG_PLATFORMS = ['discord', 'telegram', 'slack', 'html'] as const;
export type DateTagPlatform = (typeof DATE_TAG_PLATFORMS)[number];

/** The platforms whose tag has a display style; HTML has none. */
export type StyledPlatform = Exclude<DateTagPlatform, 'html'>;

/**
 * One list of styles for every platform, named as Discord names them: each platform writes
 * them in its own syntax (`f` is `Dt` for Telegram, `{date_short} {time}` for Slack).
 */
export type TagStyle = DiscordStyle;
export const TAG_STYLES = DISCORD_STYLES;
export const DEFAULT_TAG_STYLE: TagStyle = 'f';
export const isTagStyle: (value: string) => value is TagStyle = isDiscordStyle;

export function isDateTagPlatform(value: string): value is DateTagPlatform {
  return (DATE_TAG_PLATFORMS as readonly string[]).includes(value);
}

export function isStyledPlatform(platform: DateTagPlatform): platform is StyledPlatform {
  return platform !== 'html';
}

/** The instant to write, and what its preview depends on. */
export interface TagMoment {
  readonly instant: Temporal.Instant;
  /** "Now", for a relative style. */
  readonly now: Temporal.Instant;
  readonly zone: string;
  readonly locale: DateLocale;
}

/**
 * Why a tag may not work: HTML has no date before year 1 (the text alone is given), and
 * Telegram or Slack may refuse a timestamp outside the signed 32-bit range (undocumented).
 */
export type DateTagWarning = 'no-html-date' | 'outside-32-bit';

export interface DateTag {
  /** What « Copier » copies. */
  readonly tag: string;
  /** What the platform will show, in the page's language and zone (an approximation). */
  readonly preview: string;
  readonly warning?: DateTagWarning;
}

/** 1901-12-13T20:45:52Z and 2038-01-19T03:14:07Z, in seconds. */
const INT32_MIN = -(2n ** 31n);
const INT32_MAX = 2n ** 31n - 1n;

/** The styles that write a clock or a calendar date, not a relative time. */
type DatedStyle = Exclude<TagStyle, 'R'>;

/** What Discord and Telegram show for each style. */
const SHOWN: Readonly<Record<DatedStyle, Intl.DateTimeFormatOptions>> = {
  t: { timeStyle: 'short' },
  T: { timeStyle: 'medium' },
  d: { dateStyle: 'short' },
  D: { dateStyle: 'long' },
  f: { dateStyle: 'long', timeStyle: 'short' },
  F: { dateStyle: 'full', timeStyle: 'short' },
};

/** `&`, `<` and `>`: what both Telegram's HTML mode and Slack read as markup. */
function escapeMarkup(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * The text a client shows when it cannot read the tag: a fixed date with its offset, so
 * that a reader in another zone is not misled (Slack's advice). Never relative: it would
 * go stale.
 */
function fallbackText({ instant, zone, locale }: TagMoment): string {
  const date = DateFormats.styled(instant, zone, locale, SHOWN.f);
  return `${date} (${DateFormats.utcOffset(DateFormats.offsetAt(instant, zone))})`;
}

/** A platform whose tag carries a timestamp in seconds and a display style. */
abstract class StyledTagWriter {
  protected abstract readonly codes: Readonly<Record<TagStyle, string>>;
  /** The platform may refuse seconds outside the signed 32-bit range. */
  protected readonly int32: boolean = true;

  /** The style as the platform writes it. */
  code(style: TagStyle): string {
    return this.codes[style];
  }

  write(style: TagStyle, moment: TagMoment): DateTag {
    const seconds = DateFormats.wholeSeconds(moment.instant);
    const written = {
      tag: this.tag(seconds.toString(), this.code(style), moment),
      preview:
        style === 'R'
          ? DateFormats.relative(moment.instant, moment.now, moment.zone, moment.locale)
          : this.shown(style, moment),
    };
    const outside = seconds < INT32_MIN || seconds > INT32_MAX;
    return this.int32 && outside ? { ...written, warning: 'outside-32-bit' } : written;
  }

  protected shown(style: DatedStyle, { instant, zone, locale }: TagMoment): string {
    return DateFormats.styled(instant, zone, locale, SHOWN[style]);
  }

  protected abstract tag(seconds: string, code: string, moment: TagMoment): string;
}

/** `<t:1700000000:f>`, typed by hand in a message (D-069 § 2). */
class DiscordWriter extends StyledTagWriter {
  protected readonly codes = { t: 't', T: 'T', d: 'd', D: 'D', f: 'f', F: 'F', R: 'R' };
  protected override readonly int32 = false;

  protected tag(seconds: string, code: string): string {
    return `<t:${seconds}:${code}>`;
  }
}

/**
 * Bot API 9.5 date-time entity, HTML parse mode:
 * `<tg-time unix="…" format="…">text</tg-time>`, the format matching `r|w?[dD]?[tT]?`.
 */
class TelegramWriter extends StyledTagWriter {
  protected readonly codes = { t: 't', T: 'T', d: 'd', D: 'D', f: 'Dt', F: 'wDt', R: 'r' };

  protected tag(seconds: string, code: string, moment: TagMoment): string {
    return `<tg-time unix="${seconds}" format="${code}">${escapeMarkup(fallbackText(moment))}</tg-time>`;
  }

  /** `d` is « 17.03.22 » in the Bot API: a two-digit year. */
  protected override shown(style: DatedStyle, moment: TagMoment): string {
    if (style !== 'd') return super.shown(style, moment);
    return DateFormats.styled(moment.instant, moment.zone, moment.locale, {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
    });
  }
}

/** `<!date^1700000000^{date_short} {time}|fallback>`, sent through the API or by a bot. */
class SlackWriter extends StyledTagWriter {
  protected readonly codes = {
    t: '{time}',
    T: '{time_secs}',
    d: '{date_num}',
    D: '{date}',
    f: '{date_short} {time}',
    F: '{date_long} {time}',
    R: '{ago}',
  };

  protected tag(seconds: string, code: string, moment: TagMoment): string {
    return `<!date^${seconds}^${code}|${DateTags.slackText(fallbackText(moment))}>`;
  }

  protected override shown(style: DatedStyle, moment: TagMoment): string {
    const { instant, zone, locale } = moment;
    switch (style) {
      // {date_num} is always `2014-02-18`.
      case 'd':
        return dateNum(instant.toZonedDateTimeISO(zone));
      // {date_short} is « Feb 18, 2014 ».
      case 'f':
        return DateFormats.styled(instant, zone, locale, {
          dateStyle: 'medium',
          timeStyle: 'short',
        });
      default:
        return super.shown(style, moment);
    }
  }
}

/** `2014-02-18`; a year past 9999 is written whole, without the ISO sign. */
function dateNum({ year, month, day }: Temporal.ZonedDateTime): string {
  const yearText = `${year < 0 ? '-' : ''}${String(Math.abs(year)).padStart(4, '0')}`;
  return `${yearText}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** `<time datetime="2023-11-14T22:13:20Z">mardi 14 novembre 2023 à 23:13:20</time>`. */
function htmlTag(moment: TagMoment): DateTag {
  const { instant, zone, locale } = moment;
  const text = DateFormats.full(instant, zone, locale);
  // Whole seconds, rounded down like the other tags (the instant's own Temporal).
  const whole = instant.round({ smallestUnit: 'second', roundingMode: 'floor' });
  // HTML has no year before 1: without `datetime`, the text itself would have to be a
  // date string, so the text alone is given.
  if (whole.toZonedDateTimeISO('UTC').year < 1) {
    return { tag: DateTags.htmlText(text), preview: text, warning: 'no-html-date' };
  }
  // Years past 9999 are written whole, without the ISO sign and its zeros (`10000-…`).
  const dateTime = whole.toString().replace(/^\+0*(\d{5,}-)/, '$1');
  return {
    tag: `<time datetime="${dateTime}">${DateTags.htmlText(text)}</time>`,
    preview: text,
  };
}

const WRITERS: Readonly<Record<StyledPlatform, StyledTagWriter>> = {
  discord: new DiscordWriter(),
  telegram: new TelegramWriter(),
  slack: new SlackWriter(),
};

export const DateTags = {
  /** The tag of a platform; HTML ignores the style. */
  write(platform: DateTagPlatform, style: TagStyle, moment: TagMoment): DateTag {
    return isStyledPlatform(platform) ? WRITERS[platform].write(style, moment) : htmlTag(moment);
  },

  /** A style as the platform writes it: `wDt`, `{ago}`. */
  code(platform: StyledPlatform, style: TagStyle): string {
    return WRITERS[platform].code(style);
  },

  /** Text inside an HTML element. */
  htmlText(text: string): string {
    return escapeMarkup(text);
  },

  /** Slack's fallback text: escaped, and a `|` cannot end it early. */
  slackText(text: string): string {
    return escapeMarkup(text).replace(/\|/g, '/');
  },
};
