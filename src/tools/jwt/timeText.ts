const UNITS = [
  ['year', 365 * 24 * 3600 * 1000],
  ['month', 30 * 24 * 3600 * 1000],
  ['day', 24 * 3600 * 1000],
  ['hour', 3600 * 1000],
  ['minute', 60 * 1000],
  ['second', 1000],
] as const;

type Unit = (typeof UNITS)[number][0];

/** The largest unit that holds the span at least once, and how many of it, rounded down. */
function largest(span: number): { readonly unit: Unit; readonly count: number } {
  const abs = Math.abs(span);
  for (const [unit, size] of UNITS) {
    if (abs >= size) return { unit, count: Math.floor(abs / size) };
  }
  return { unit: 'second', count: 0 };
}

/** « 3 hours ago », « in 2 days », « dans 10 ans »: a time against now. */
export function relativeTime(time: number, now: number, locale: string): string {
  const { unit, count } = largest(time - now);
  return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(
    time < now ? -count : count,
    unit,
  );
}

/** « 1 hour », « 10 years »: a length of time, in its largest unit. */
export function duration(span: number, locale: string): string {
  const { unit, count } = largest(span);
  return new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' }).format(count);
}

/** A date to the second, in the visitor's time zone, with the zone's name. */
export function dateTime(time: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'long',
  }).format(time);
}
