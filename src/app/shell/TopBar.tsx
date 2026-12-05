import { Fragment } from 'react';

import { Icon } from '../../ui/icons';
import { Link } from '../router/Link';
import type { Theme } from '../theme/ThemePreference';

/** One step of the breadcrumb; the last one is the page shown and has no link. */
export interface Crumb {
  readonly label: string;
  readonly to?: string;
}

interface TopBarProps {
  readonly trail: readonly Crumb[];
  readonly theme: Theme;
  readonly onToggleTheme: () => void;
  /** Shows the sidebar again: folded on a computer, hidden on a phone. */
  readonly onOpenSidebar: () => void;
}

/** The thin bar above every page: where you are, the privacy promise, the theme button. */
export function TopBar({
  trail,
  theme,
  onToggleTheme,
  onOpenSidebar,
}: TopBarProps): React.JSX.Element {
  const dark = theme === 'dark';
  return (
    <header className="topbar">
      <button
        type="button"
        className="icon-button topbar-menu"
        aria-label="Afficher la barre latérale"
        aria-controls="barre-laterale"
        onClick={onOpenSidebar}
      >
        <Icon name="menu" size={20} />
      </button>
      {trail.length > 0 ? (
        <nav aria-label="Fil d’Ariane" className="topbar-trail">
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
      <span className="local-pill">Tout reste sur cet appareil</span>
      <button
        type="button"
        className="icon-button icon-button-outlined"
        aria-label={dark ? 'Passer en mode clair' : 'Passer en mode sombre'}
        onClick={onToggleTheme}
      >
        <Icon name={dark ? 'sun' : 'moon'} size={18} />
      </button>
    </header>
  );
}
