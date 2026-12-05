import { Fragment } from 'react';

import { Icon } from '../../ui/icons';
import { ZapIcon } from '../../ui/ZapIcon';
import { isLocale, LOCALES, type Locale } from '../i18n/Locale';
import { useLocale } from '../i18n/LocaleContext';
import { defineMessages, useMessages } from '../i18n/translations';
import { Link } from '../router/Link';
import type { Theme } from '../theme/ThemePreference';

const messages = defineMessages({
  en: {
    brand: 'zap, home',
    tools: 'Tools',
    breadcrumb: 'Breadcrumb',
    local: 'Everything stays on this device',
    language: 'Language',
    toLight: 'Switch to light mode',
    toDark: 'Switch to dark mode',
  },
  fr: {
    brand: 'zap, accueil',
    tools: 'Outils',
    breadcrumb: 'Fil d’Ariane',
    local: 'Tout reste sur cet appareil',
    language: 'Langue',
    toLight: 'Passer en mode clair',
    toDark: 'Passer en mode sombre',
  },
});

/** One step of the breadcrumb; the last one is the page shown and has no link. */
export interface Crumb {
  readonly label: string;
  readonly to?: string;
}

interface TopBarProps {
  readonly trail: readonly Crumb[];
  readonly theme: Theme;
  readonly onToggleTheme: () => void;
  readonly onChangeLocale: (locale: Locale) => void;
  /**
   * Opens the sheet of families. Given on tool pages only: on a phone they have their own
   * bottom bar, so this button stands in for the site's (D-049). Hidden on a computer.
   */
  readonly onBrowseTools?: (() => void) | undefined;
  /** Whether the sheet of families is open. */
  readonly toolsOpen?: boolean;
}

/**
 * The thin bar above every page: where you are, the privacy promise, language and theme.
 * On a phone it carries the logo instead of the trail, since the sidebar is gone.
 */
export function TopBar({
  trail,
  theme,
  onToggleTheme,
  onChangeLocale,
  onBrowseTools,
  toolsOpen = false,
}: TopBarProps): React.JSX.Element {
  const t = useMessages(messages);
  const locale = useLocale();
  const dark = theme === 'dark';
  return (
    <header className="topbar">
      {onBrowseTools !== undefined && (
        <button
          type="button"
          className="icon-button topbar-menu"
          aria-label={t.tools}
          aria-haspopup="dialog"
          aria-expanded={toolsOpen}
          onClick={onBrowseTools}
        >
          <Icon name="menu" size={20} />
        </button>
      )}
      <Link to="/" className="brand topbar-brand" aria-label={t.brand}>
        <ZapIcon size={28} />
        <span className="brand-name">zap</span>
      </Link>
      {trail.length > 0 ? (
        <nav aria-label={t.breadcrumb} className="topbar-trail">
          {trail.map((crumb, index) => (
            <Fragment key={crumb.label}>
              {index > 0 && <span aria-hidden="true">/</span>}
              {crumb.to === undefined ? (
                <span aria-current="page">{crumb.label}</span>
              ) : (
                <Link to={crumb.to}>{crumb.label}</Link>
              )}
            </Fragment>
          ))}
        </nav>
      ) : (
        <span className="topbar-trail" />
      )}
      <span className="local-pill">{t.local}</span>
      {/* A native menu: keyboard, screen readers and phones handle it on their own (D-042). */}
      <label className="locale-menu">
        <span className="visually-hidden">{t.language}</span>
        <select
          value={locale}
          onChange={(event) => {
            const chosen = event.target.value;
            if (isLocale(chosen)) {
              onChangeLocale(chosen);
            }
          }}
        >
          {LOCALES.map((option) => (
            <option key={option} value={option} lang={option}>
              {option.toUpperCase()}
            </option>
          ))}
        </select>
        <Icon name="chevron-down" size={16} />
      </label>
      <button
        type="button"
        className="icon-button icon-button-outlined"
        aria-label={dark ? t.toLight : t.toDark}
        onClick={onToggleTheme}
      >
        <Icon name={dark ? 'sun' : 'moon'} size={18} />
      </button>
    </header>
  );
}
