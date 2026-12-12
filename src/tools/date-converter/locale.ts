import type { DateLocale } from '../../engines/dates/Reading';

/** The examples of E1 and of the help (spec § 9). */
export const EXAMPLES: Readonly<Record<DateLocale, readonly string[]>> = {
  en: ['1700000000', '03/04/2026 14:30', 'in 2 weeks'],
  fr: ['1700000000', '03/04/2026 14:30', 'dans 2 semaines'],
};

/** Whether the browser asks for the United States: an English page then reads month / day. */
export function isUsRegion(language: string): boolean {
  try {
    return new Intl.Locale(language).region === 'US';
  } catch {
    return false;
  }
}
