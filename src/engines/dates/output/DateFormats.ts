import { NANOSECONDS } from '../input/TimestampReader';
import type { DateLocale, DiscordStyle, RelativeUnit } from '../Reading';

/**
 * The result lines of the converter (spec § 2.4), pure functions of an instant, a time
 * zone and the page's language. Words come from `Intl`; RFC 2822 is always English.
 */

const RFC_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const RFC_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** Units of « il y a 3 ans », largest first. */
const RELATIVE_ORDER = ['years', 'months', 'weeks', 'days', 'hours', 'minutes', 'seconds'] as const;

/** `Intl.RelativeTimeFormat` names its units in the singular. */
const SINGULAR: Readonly<Record<RelativeUnit, Intl.RelativeTimeFormatUnit>> = {
  years: 'year',
  months: 'month',
  weeks: 'week',
  days: 'day',
  hours: 'hour',
  minutes: 'minute',
  seconds: 'second',
};

/** A count of nanoseconds in a larger unit, decimals only when there are some. */
function scaled(nanoseconds: bigint, unit: bigint): string {
  const sign = nanoseconds < 0n ? '-' : '';
  const size = nanoseconds < 0n ? -nanoseconds : nanoseconds;
  const whole = (size / unit).toString();
  const rest = size % unit;
  if (rest === 0n) return `${sign}${whole}`;
  const places = unit.toString().length - 1;
  return `${sign}${whole}.${rest.toString().padStart(places, '0').replace(/0+$/, '')}`;
}

/** The parts a date or time style stands for: an era cannot be added to a style. */
function partsOf(
  options: Intl.DateTimeFormatOptions,
  locale: DateLocale,
): Intl.DateTimeFormatOptions {
  const { dateStyle, timeStyle, ...rest } = options;
  const date: Intl.DateTimeFormatOptions =
    dateStyle === undefined
      ? {}
      : dateStyle === 'short'
        ? { day: '2-digit', month: '2-digit', year: 'numeric' }
        : {
            ...(dateStyle === 'full' ? { weekday: 'long' } : {}),
            day: 'numeric',
            month: dateStyle === 'medium' ? 'short' : 'long',
            year: 'numeric',
          };
  const time: Intl.DateTimeFormatOptions =
    timeStyle === undefined
      ? {}
      : {
          hour: hourStyle(locale),
          minute: '2-digit',
          ...(timeStyle === 'short' ? {} : { second: '2-digit' }),
        };
  return { ...rest, ...date, ...time };
}

/** The parts of « il y a 3 ans », counted on the calendar of the zone. */
type Span = Readonly<Record<RelativeUnit, number>>;

function calendarSpan(
  instant: Temporal.Instant,
  now: Temporal.Instant,
  zone: string,
): Span | undefined {
  try {
    const span = now.toZonedDateTimeISO(zone).until(instant.toZonedDateTimeISO(zone), {
      largestUnit: 'years',
      smallestUnit: 'seconds',
      roundingMode: 'trunc',
    });
    return {
      years: span.years,
      months: span.months,
      weeks: Math.trunc(span.days / 7),
      days: span.days,
      hours: span.hours,
      minutes: span.minutes,
      seconds: span.seconds,
    };
  } catch (error) {
    // Near the limits of Temporal, the calendar steps past them: the elapsed time is used.
    if (error instanceof RangeError) return undefined;
    /* v8 ignore next -- Temporal throws RangeError only */
    throw error;
  }
}

/** Seconds, then days and years of 365.2425 days: no step of the count can overflow. */
function elapsedSpan(instant: Temporal.Instant, now: Temporal.Instant): Span {
  const seconds = (instant.epochNanoseconds - now.epochNanoseconds) / NANOSECONDS.s;
  const days = seconds / 86_400n;
  return {
    years: Number((days * 10_000n) / 3_652_425n),
    months: 0,
    weeks: Number(days / 7n),
    days: Number(days),
    hours: Number(seconds / 3_600n),
    minutes: Number(seconds / 60n),
    seconds: Number(seconds),
  };
}

function format(
  instant: Temporal.Instant,
  zone: string,
  locale: DateLocale,
  options: Intl.DateTimeFormatOptions,
): string {
  // Before year 1 the era is written (« 20 avril 271822 av. J.-C. »), else the year lies;
  // a time alone has no year to mislead.
  const hasDate =
    options.dateStyle !== undefined || options.year !== undefined || options.day !== undefined;
  const beforeYearOne = hasDate && instant.toZonedDateTimeISO(zone).year < 1;
  const shown = beforeYearOne ? { ...partsOf(options, locale), era: 'short' as const } : options;
  // Temporal's range is the same as Date's: every instant has its millisecond count.
  const parts = new Intl.DateTimeFormat(locale, { ...shown, timeZone: zone }).formatToParts(
    instant.epochMilliseconds,
  );
  // French writes the first of the month « 1er » (« vendredi 1er mai »), Intl does not.
  return parts
    .map(({ type, value }) => (locale === 'fr' && type === 'day' && value === '1' ? '1er' : value))
    .join('');
}

/** « 02:30 » in French, « 2:30 AM » in English. */
function hourStyle(locale: DateLocale): '2-digit' | 'numeric' {
  return locale === 'fr' ? '2-digit' : 'numeric';
}

const two = (value: number): string => String(value).padStart(2, '0');

export const DateFormats = {
  /** « vendredi 11 décembre 2026 à 14:32:08 ». */
  full(instant: Temporal.Instant, zone: string, locale: DateLocale): string {
    return format(instant, zone, locale, { dateStyle: 'full', timeStyle: 'medium' });
  },

  /** « vendredi 25 décembre 2026 à 14:32 »: the date a relative expression gives. */
  fullShort(instant: Temporal.Instant, zone: string, locale: DateLocale): string {
    return format(instant, zone, locale, { dateStyle: 'full', timeStyle: 'short' });
  },

  /** `1796995928`, decimals only when the instant has some. */
  seconds(instant: Temporal.Instant): string {
    return scaled(instant.epochNanoseconds, NANOSECONDS.s);
  },

  milliseconds(instant: Temporal.Instant): string {
    return scaled(instant.epochNanoseconds, NANOSECONDS.ms);
  },

  /** `2026-12-11T13:32:08Z`; fractions only when not zero, six-digit years when needed. */
  isoUtc(instant: Temporal.Instant): string {
    return instant.toString();
  },

  /** `2026-12-11T14:32:08+01:00`. */
  isoOffset(instant: Temporal.Instant, zone: string): string {
    return instant.toZonedDateTimeISO(zone).toString({ timeZoneName: 'never' });
  },

  /** `Fri, 11 Dec 2026 13:32:08 GMT`: the format is English whatever the page. */
  rfc2822(instant: Temporal.Instant): string {
    const utc = instant.toZonedDateTimeISO('UTC');
    const day = RFC_DAYS[utc.dayOfWeek - 1] ?? '';
    const month = RFC_MONTHS[utc.month - 1] ?? '';
    const year = utc.year < 0 ? String(utc.year) : String(utc.year).padStart(4, '0');
    const time = `${two(utc.hour)}:${two(utc.minute)}:${two(utc.second)}`;
    return `${day}, ${two(utc.day)} ${month} ${year} ${time} GMT`;
  },

  /**
   * « il y a 3 ans », « dans 2 semaines », « maintenant »: the largest unit that is not
   * zero, counted on the calendar of the zone, cut and not rounded. « Now » is taken at the
   * whole second, as a relative expression is (« dans 2 semaines » stays 2 weeks).
   */
  relative(
    instant: Temporal.Instant,
    current: Temporal.Instant,
    zone: string,
    locale: DateLocale,
  ): string {
    const now = current.round({ smallestUnit: 'second', roundingMode: 'floor' });
    // From the whole second, as a relative expression is read (spec 2.4): « dans 2 semaines »
    // stays two weeks and not 13 days 23:59:59.
    const from = now.round({ smallestUnit: 'second', roundingMode: 'floor' });
    const parts = calendarSpan(instant, from, zone) ?? elapsedSpan(instant, from);
    const unit = RELATIVE_ORDER.find((name) => parts[name] !== 0);
    if (unit === undefined) {
      return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(0, 'second');
    }
    return new Intl.RelativeTimeFormat(locale).format(parts[unit], SINGULAR[unit]);
  },

  /** The words of a relative expression as read: « dans 2 semaines », « hier ». */
  relativeWords(amount: number, unit: RelativeUnit, midnight: boolean, locale: DateLocale): string {
    if (midnight || amount === 0) {
      return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(
        amount,
        SINGULAR[unit],
      );
    }
    return new Intl.RelativeTimeFormat(locale).format(amount, SINGULAR[unit]);
  },

  /** Week of the ISO year, day of the year, and the code `2026-W50-5`. */
  isoWeek(
    instant: Temporal.Instant,
    zone: string,
  ): { readonly week: number; readonly dayOfYear: number; readonly code: string } {
    const at = instant.toZonedDateTimeISO(zone);
    // The ISO calendar always has a week: `undefined` is for other calendars.
    const week = at.weekOfYear ?? 0;
    const year = at.yearOfWeek ?? at.year;
    const yearText = year >= 0 && year <= 9999 ? String(year).padStart(4, '0') : String(year);
    return {
      week,
      dayOfYear: at.dayOfYear,
      code: `${yearText}-W${two(week)}-${String(at.dayOfWeek)}`,
    };
  },

  /** The date and time as read, for « Lu comme »: « vendredi 3 avril 2026 » and « 14:30 ». */
  readingParts(
    instant: Temporal.Instant,
    zone: string,
    locale: DateLocale,
  ): { readonly date: string; readonly time: string } {
    const at = instant.toZonedDateTimeISO(zone);
    const date = format(instant, zone, locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    const withSeconds = at.second !== 0 || at.millisecond !== 0;
    const time = format(instant, zone, locale, {
      hour: hourStyle(locale),
      minute: '2-digit',
      ...(withSeconds ? { second: '2-digit' } : {}),
    });
    return { date, time };
  },

  /** « ven. 11 déc. 2026, 14:32:08 », for the list of other time zones. */
  short(instant: Temporal.Instant, zone: string, locale: DateLocale): string {
    return format(instant, zone, locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: hourStyle(locale),
      minute: '2-digit',
      second: '2-digit',
    });
  },

  /** « 07:13 » or « 7:13 AM », seconds only when asked: the clock of a zone in a list. */
  clock(instant: Temporal.Instant, zone: string, locale: DateLocale, seconds: boolean): string {
    return format(instant, zone, locale, {
      hour: hourStyle(locale),
      minute: '2-digit',
      ...(seconds ? { second: '2-digit' } : {}),
    });
  },

  /** « mer. 15 nov. »: the day of a zone, without the year. */
  day(instant: Temporal.Instant, zone: string, locale: DateLocale): string {
    return format(instant, zone, locale, { weekday: 'short', day: 'numeric', month: 'short' });
  },

  /** `UTC+1`, `UTC−5`, `UTC+5:30`, with a true minus sign. */
  utcOffset(offset: string): string {
    const sign = offset.startsWith('-') ? '\u2212' : '+';
    const [hours = '0', minutes = '00', seconds] = offset.slice(1).split(':');
    const tail =
      seconds !== undefined ? `:${minutes}:${seconds}` : minutes === '00' ? '' : `:${minutes}`;
    return `UTC${sign}${String(Number(hours))}${tail}`;
  },

  /** The offset of a zone at an instant: `+01:00`. */
  offsetAt(instant: Temporal.Instant, zone: string): string {
    return instant.toZonedDateTimeISO(zone).offset;
  },

  /** `<t:1700000000:f>`: whole seconds, rounded down (D-069 § 2). */
  discordTag(instant: Temporal.Instant, style: DiscordStyle): string {
    const nanoseconds = instant.epochNanoseconds;
    let seconds = nanoseconds / NANOSECONDS.s;
    if (nanoseconds < 0n && nanoseconds % NANOSECONDS.s !== 0n) seconds -= 1n;
    return `<t:${seconds.toString()}:${style}>`;
  },

  /** What Discord shows for the tag, in the page's language and zone (an approximation). */
  discordPreview(
    instant: Temporal.Instant,
    style: DiscordStyle,
    now: Temporal.Instant,
    zone: string,
    locale: DateLocale,
  ): string {
    if (style === 'R') return DateFormats.relative(instant, now, zone, locale);
    return format(instant, zone, locale, DISCORD_OPTIONS[style]);
  },
};

const DISCORD_OPTIONS: Readonly<Record<Exclude<DiscordStyle, 'R'>, Intl.DateTimeFormatOptions>> = {
  t: { timeStyle: 'short' },
  T: { timeStyle: 'medium' },
  d: { dateStyle: 'short' },
  D: { dateStyle: 'long' },
  f: { dateStyle: 'long', timeStyle: 'short' },
  F: { dateStyle: 'full', timeStyle: 'short' },
};
