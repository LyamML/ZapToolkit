import type { Locale } from '../i18n/Locale';

/** Shown at the bottom of the sidebar: a dated site looks alive. Update with each release. */
export const RELEASE = { version: '0.3', date: '2026-12-05' } as const;

/** The release day in the page's language: "Dec 5, 2026", "5 déc. 2026". */
export function releaseDate(locale: Locale): string {
  const [year = 0, month = 1, day = 1] = RELEASE.date.split('-').map(Number);
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(year, month - 1, day));
}

export const REPOSITORY = 'https://github.com/LyamML/ZapToolkit';
