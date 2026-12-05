import type { Locale } from './Locale';
import { useLocale } from './LocaleContext';

/** The texts of one part of the interface, in every language of the site. */
export type Translations<T> = Readonly<Record<Locale, T>>;

/**
 * Declares the texts of one part of the interface. English is the reference (D-042):
 * the compiler refuses a French text missing, or one English does not have. Texts that
 * take values are functions: `count: (n: number) => \`${n} tools\``.
 * Each part keeps its texts next to its code, so a tool's texts load with the tool.
 */
export function defineMessages<T extends object>(messages: {
  readonly en: T;
  readonly fr: NoInfer<T>;
}): Translations<T> {
  return messages;
}

/** The texts of a part of the interface, in the language of the page. */
export function useMessages<T>(translations: Translations<T>): T {
  return translations[useLocale()];
}
