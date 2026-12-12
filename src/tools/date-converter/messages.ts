import type { DateError } from '../../engines/dates/DateError';
import { DateFormats } from '../../engines/dates/output/DateFormats';
import type { DateLocale, Reading, ReadingNote } from '../../engines/dates/Reading';
import { ZoneNames } from '../../engines/dates/zones/ZoneNames';
import type { DateTexts } from './texts';

/** Names only: these dates are given as fields, never parsed (2000 is a leap year). */
function nameOf(
  locale: DateLocale,
  month: number,
  day: number,
  options: Intl.DateTimeFormatOptions,
): string {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(
    Date.UTC(2000, month - 1, day),
  );
}

/** « 4 mars », « March 4 ». */
export function dayMonthName(locale: DateLocale, month: number, day: number): string {
  return nameOf(locale, month, day, { day: 'numeric', month: 'long' });
}

/** « 31 février 2026 », « February 31, 2026 », for a day that does not exist. */
export function impossibleDate(
  locale: DateLocale,
  year: number,
  month: number,
  day: number,
): string {
  const monthName = nameOf(locale, month, 1, { month: 'long' });
  return locale === 'fr'
    ? `${String(day)} ${monthName} ${String(year)}`
    : `${monthName} ${String(day)}, ${String(year)}`;
}

/** « lundi » for 1, as Temporal counts (1 January 2024 was a Monday). */
export function weekdayName(locale: DateLocale, day: number): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(
    Date.UTC(2024, 0, day),
  );
}

/** « 14:30 », « 2:30 PM » for a time of day. */
function timeText(time: Temporal.PlainTime, locale: DateLocale): string {
  const withSeconds = time.second !== 0;
  return new Intl.DateTimeFormat(locale, {
    hour: locale === 'fr' ? '2-digit' : 'numeric',
    minute: '2-digit',
    ...(withSeconds ? { second: '2-digit' } : {}),
    timeZone: 'UTC',
  }).format(Date.UTC(2000, 0, 1, time.hour, time.minute, time.second));
}

/** The sentence of an error (spec 2.8), in the page's language. */
export function errorText(error: DateError, t: DateTexts, locale: DateLocale): string {
  const { details } = error;
  switch (error.code) {
    case 'unrecognised':
      return t.errors.unrecognised;
    case 'invalid-day':
      return t.errors.invalidDay(
        impossibleDate(locale, details.year ?? 0, details.month ?? 1, details.day ?? 0),
      );
    case 'invalid-month':
      return t.errors.invalidMonth(details.month ?? 0);
    case 'invalid-time':
      return details.time === undefined
        ? t.errors.invalidTimeShort
        : t.errors.invalidTime(details.time);
    case 'invalid-week':
      return t.errors.invalidWeek(details.year ?? 0, details.week ?? 0);
    case 'invalid-day-of-year':
      return t.errors.invalidDayOfYear(details.year ?? 0, details.day ?? 0);
    case 'two-digit-year':
      return t.errors.twoDigitYear(details.year ?? 0);
    case 'too-many-digits':
      return t.errors.tooManyDigits;
    case 'out-of-range':
      return t.errors.outOfRange;
    case 'too-long':
      return t.errors.tooLong;
    case 'unknown-zone':
      return t.errors.unknownZone(details.zone ?? '');
    case 'invalid-offset':
      return t.errors.invalidOffset(details.offset ?? '');
    case 'offset-mismatch':
      return t.errors.offsetMismatch(details.offset ?? '', details.zone ?? '');
  }
}

/** A note under « Lu comme » (spec 2.7); the overlap also has its button. */
export function noteText(note: ReadingNote, t: DateTexts, locale: DateLocale): string {
  switch (note.code) {
    case 'gap':
      return t.notes.gap(
        timeText(note.requested, locale),
        ZoneNames.cityOf(note.zone, locale),
        timeText(note.taken, locale),
      );
    case 'overlap': {
      const offset = note.chosen === 'earlier' ? note.earlierOffset : note.laterOffset;
      return t.notes.overlap(
        timeText(note.time, locale),
        ZoneNames.cityOf(note.zone, locale),
        note.chosen,
        DateFormats.utcOffset(offset),
      );
    }
    case 'extended-year':
      return t.notes.extendedYear;
    case 'month-end':
      return t.notes.monthEnd(
        note.day,
        impossibleDate(locale, note.taken.year, note.taken.month, note.taken.day),
      );
    case 'weekday-mismatch':
      return t.notes.weekday(weekdayName(locale, note.actual), weekdayName(locale, note.written));
    case 'truncated':
      return t.notes.truncated;
    case 'calendar-ignored':
      return t.notes.calendarIgnored(note.calendar);
  }
}

/** The pieces of the « Lu comme » line: what was understood, in bold, then the details. */
export interface ReadAs {
  readonly main: string;
  readonly details: readonly string[];
  /** For screen readers: changes only when the kind of reading changes (spec § 4). */
  readonly announce: string;
}

/** `zone` is the reading zone: a relative expression is counted there. */
export function readAsText(
  reading: Reading,
  zone: string,
  t: DateTexts,
  locale: DateLocale,
): ReadAs {
  const { source, instant } = reading;
  if (source.kind === 'timestamp') {
    if (source.discord !== undefined) {
      const style = source.discord.style;
      return {
        main: t.discordTag,
        details: style === undefined ? [] : [t.discordStyle(style)],
        announce: t.announce.discord,
      };
    }
    const details = !source.guessed
      ? [t.forced]
      : source.unit === 's'
        ? []
        : [t.digits(source.digits)];
    return {
      main: t.timestampIn[source.unit],
      details,
      // « (forcé) » is said too: the reading changed even if the kind did not.
      announce: [t.announce.timestamp(t.timestampIn[source.unit]), ...details].join(' '),
    };
  }
  if (source.kind === 'relative') {
    const words = DateFormats.relativeWords(source.amount, source.unit, source.midnight, locale);
    const date = source.midnight
      ? t.dateTime(DateFormats.readingParts(instant, zone, locale).date, t.midnight)
      : DateFormats.fullShort(instant, zone, locale);
    return { main: t.relativeSo(words, date), details: [], announce: t.announce.relative };
  }
  const parts = DateFormats.readingParts(instant, source.zone, locale);
  const details: string[] = [];
  const main =
    source.timeOnly === true
      ? t.today(parts.time)
      : t.dateTime(parts.date, source.hasTime ? parts.time : t.midnight);
  if (source.timeOnly === true) details.push(`(${parts.date})`);
  let announce = t.announce.date;
  if (source.order !== undefined) {
    const order = source.order.used === 'day-month' ? t.dayMonth : t.monthDay;
    details.push(
      source.order.reason === 'only' ? `${order.slice(0, -1)}, ${t.onlyReading})` : order,
    );
    announce = t.announce.dateOrder(order.slice(1, -1));
  }
  if (source.written === 'offset') details.push(`(${t.writtenOffset(source.zone)})`);
  if (source.written === 'zone') details.push(`(${t.writtenZone(source.zone)})`);
  if (reading.notes.some((note) => note.code === 'gap' || note.code === 'overlap')) {
    details.push(`(${DateFormats.utcOffset(DateFormats.offsetAt(instant, source.zone))})`);
  }
  // The time chosen in a repeated hour is said when « Prendre la seconde » changes it.
  const overlap = reading.notes.find((note) => note.code === 'overlap');
  if (overlap !== undefined) announce = `${announce}. ${noteText(overlap, t, locale)}`;
  return { main, details, announce };
}
