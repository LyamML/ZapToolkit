export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'zap.theme';

function isTheme(value: string | null): value is Theme {
  return value === 'light' || value === 'dark';
}

/**
 * Light or dark: the system setting by default, then the choice made with the header button,
 * saved in this browser (ux-ui.md § 8). The CSS reads it from `data-theme` on <html>.
 */
export class ThemePreference {
  private saved: Theme | null;

  constructor(
    private readonly storage: Storage,
    private readonly systemPrefersDark: { readonly matches: boolean },
  ) {
    const stored = storage.getItem(STORAGE_KEY);
    this.saved = isTheme(stored) ? stored : null;
  }

  static forBrowser(): ThemePreference {
    return new ThemePreference(
      window.localStorage,
      window.matchMedia('(prefers-color-scheme: dark)'),
    );
  }

  current(): Theme {
    return this.saved ?? (this.systemPrefersDark.matches ? 'dark' : 'light');
  }

  toggle(): Theme {
    this.saved = this.current() === 'dark' ? 'light' : 'dark';
    try {
      this.storage.setItem(STORAGE_KEY, this.saved);
    } catch {
      // Storage blocked: the choice lasts for this visit only.
    }
    return this.saved;
  }

  /** Forgets the choice: the system setting decides again. */
  reset(): void {
    this.saved = null;
    try {
      this.storage.removeItem(STORAGE_KEY);
    } catch {
      // Storage blocked: nothing was saved anyway.
    }
  }

  apply(root: HTMLElement): void {
    if (this.saved === null) {
      delete root.dataset['theme'];
    } else {
      root.dataset['theme'] = this.saved;
    }
  }
}
