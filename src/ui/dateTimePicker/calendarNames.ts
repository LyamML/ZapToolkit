import type { Locale } from '../../app/i18n/Locale';
import type { CivilDate } from './CivilDate';

/**
 * Names of months, weekdays and days in the language of the page (Intl). Every date is
 * formatted at noon UTC in the UTC zone, so the device's zone never moves the day, and
 * `setUTCFullYear` keeps years 1 to 99 (`Date.UTC` would read 26 as 1926).
 */
function utc(year: number, month: number, day: number): Date {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(12);
  return date;
}

function format(locale: Locale, options: Intl.DateTimeFormatOptions, date: Date): string {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(date);
}

function capitalise(text: string, locale: Locale): string {
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

/** « Décembre 2026 », "December 2026": the title of a month. */
export function monthTitle(locale: Locale, year: number, month: number): string {
  return capitalise(
    format(locale, { month: 'long', year: 'numeric' }, utc(year, month, 1)),
    locale,
  );
}

/** « Déc. », "Dec": a cell of the month grid. */
export function monthShort(locale: Locale, month: number): string {
  return capitalise(format(locale, { month: 'short' }, utc(2001, month, 1)), locale);
}

/** « Lun. » … « Dim. », "Mon" … "Sun": the head of the day grid, Monday first. */
export function weekdays(locale: Locale): readonly { short: string; long: string }[] {
  // 2001-01-01 was a Monday.
  return Array.from({ length: 7 }, (_, index) => {
    const date = utc(2001, 1, 1 + index);
    return {
      short: capitalise(format(locale, { weekday: 'short' }, date), locale),
      long: format(locale, { weekday: 'long' }, date),
    };
  });
}

/** « lundi 14 décembre 2026 », "Monday, December 14, 2026": what a day cell is called. */
export function dayName(locale: Locale, date: CivilDate): string {
  return format(locale, { dateStyle: 'full' }, utc(date.year, date.month, date.day));
}
