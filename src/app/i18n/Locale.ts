/** The languages of the site, English first (D-042). */
export const LOCALES = ['en', 'fr'] as const;

export type Locale = (typeof LOCALES)[number];

/** Spoken when the browser asks for no language the site knows. */
export const DEFAULT_LOCALE: Locale = 'en';

/** A text in every language of the site, for data such as the catalogue's tool names. */
export type LocalText = Readonly<Record<Locale, string>>;

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

/**
 * The first language of the browser's list that the site speaks, region ignored
 * ("fr-CA" is French); English when none.
 */
export function localeFromBrowser(languages: readonly string[]): Locale {
  for (const language of languages) {
    const base = language.split('-')[0]?.toLowerCase();
    if (isLocale(base)) {
      return base;
    }
  }
  return DEFAULT_LOCALE;
}
