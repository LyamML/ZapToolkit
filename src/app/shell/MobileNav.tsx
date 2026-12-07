import type { Ref } from 'react';

import { Icon, type IconName } from '../../ui/icons';
import { defineMessages, useMessages } from '../i18n/translations';
import { Link } from '../router/Link';
import { RECENTS_PATH, SETTINGS_PATH } from './paths';

const messages = defineMessages({
  en: {
    label: 'Quick access',
    home: 'Home',
    tools: 'Tools',
    search: 'Search for a tool',
    recent: 'Recent',
    settings: 'Settings',
  },
  fr: {
    label: 'Accès rapide',
    home: 'Accueil',
    tools: 'Outils',
    search: 'Chercher un outil',
    recent: 'Récents',
    settings: 'Paramètres',
  },
});

interface MobileNavProps {
  readonly pathname: string;
  /** Whether the sheet of families is open. */
  readonly toolsOpen: boolean;
  /** Opens the sheet of families, or closes it from the copy of the bar it carries. */
  readonly onToggleTools: () => void;
  readonly onOpenSearch: () => void;
  /** Called on a link, before the page changes (the sheet closes). */
  readonly onNavigate?: (() => void) | undefined;
  /** The search button, where the focus goes back after a search opened from the sheet. */
  readonly searchRef?: Ref<HTMLButtonElement> | undefined;
}

function NavLink({
  to,
  icon,
  label,
  pathname,
  onNavigate,
}: {
  readonly to: string;
  readonly icon: IconName;
  readonly label: string;
  readonly pathname: string;
  readonly onNavigate: (() => void) | undefined;
}): React.JSX.Element {
  return (
    <Link
      to={to}
      className="mobile-nav-item"
      aria-current={pathname === to ? 'page' : undefined}
      onClick={onNavigate}
    >
      <Icon name={icon} size={22} />
      <span>{label}</span>
    </Link>
  );
}

/**
 * The bar at the bottom of a phone, in place of the sidebar (D-049): Home, Tools (the
 * sheet of families), Search in the middle, Recent and Settings. On every page, tool pages
 * included: their own bottom bar sits right above it (D-062 § 5). Hidden from 900 px up
 * (shell.css).
 */
export function MobileNav({
  pathname,
  toolsOpen,
  onToggleTools,
  onOpenSearch,
  onNavigate,
  searchRef,
}: MobileNavProps): React.JSX.Element {
  const t = useMessages(messages);
  return (
    <nav className="mobile-nav" aria-label={t.label}>
      <NavLink to="/" icon="home" label={t.home} pathname={pathname} onNavigate={onNavigate} />
      <button
        type="button"
        className="mobile-nav-item"
        aria-haspopup="dialog"
        aria-expanded={toolsOpen}
        onClick={onToggleTools}
      >
        <Icon name="tiles" size={22} />
        <span>{t.tools}</span>
      </button>
      <button
        ref={searchRef}
        type="button"
        className="mobile-nav-search"
        aria-label={t.search}
        aria-haspopup="dialog"
        onClick={onOpenSearch}
      >
        <Icon name="search" size={22} />
      </button>
      <NavLink
        to={RECENTS_PATH}
        icon="clock"
        label={t.recent}
        pathname={pathname}
        onNavigate={onNavigate}
      />
      <NavLink
        to={SETTINGS_PATH}
        icon="sliders"
        label={t.settings}
        pathname={pathname}
        onNavigate={onNavigate}
      />
    </nav>
  );
}
