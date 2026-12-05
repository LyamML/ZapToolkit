import { isLocale, localeFromBrowser, type Locale } from './Locale';

const STORAGE_KEY = 'zap.locale';

/**
 * English or French: the browser's language by default, then the choice made in the
 * top bar's menu, saved in this browser like the theme (D-042).
 */
export class LocalePreference {
  private saved: Locale | null;

  constructor(
    private readonly storage: Storage,
    private readonly browserLanguages: readonly string[],
  ) {
    const stored = storage.getItem(STORAGE_KEY);
    this.saved = isLocale(stored) ? stored : null;
  }

  static forBrowser(): LocalePreference {
    return new LocalePreference(window.localStorage, window.navigator.languages);
  }

  current(): Locale {
    return this.saved ?? localeFromBrowser(this.browserLanguages);
  }

  choose(locale: Locale): Locale {
    this.saved = locale;
    try {
      this.storage.setItem(STORAGE_KEY, locale);
    } catch {
      // Storage blocked: the choice lasts for this visit only.
    }
    return locale;
  }

  /** Forgets the choice: the browser's language decides again. */
  reset(): void {
    this.saved = null;
    try {
      this.storage.removeItem(STORAGE_KEY);
    } catch {
      // Storage blocked: nothing was saved anyway.
    }
  }

  /** The page's `lang`: screen readers pronounce it right, the browser hyphenates it right. */
  apply(root: HTMLElement): void {
    root.lang = this.current();
  }
}
