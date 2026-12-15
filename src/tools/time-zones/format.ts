import type { DateLocale } from '../../engines/dates/Reading';

/** « vendredi 29 mars 2026 » for `2026-03-29`: a calendar date, read in no zone at all. */
export function plainDay(date: string, locale: DateLocale): string {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
    .formatToParts(Date.UTC(year, month - 1, day))
    .map(({ type, value }) => (locale === 'fr' && type === 'day' && value === '1' ? '1er' : value))
    .join('');
}

/** `+01:00` for 60 minutes: the way `DateFormats.utcOffset` reads an offset. */
export function offsetOf(minutes: number): string {
  const size = Math.abs(minutes);
  const hours = String(Math.floor(size / 60)).padStart(2, '0');
  const rest = String(size % 60).padStart(2, '0');
  return `${minutes < 0 ? '-' : '+'}${hours}:${rest}`;
}
