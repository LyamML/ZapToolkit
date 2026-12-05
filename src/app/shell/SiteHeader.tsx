import { useEffect } from 'react';

import { Icon } from '../../ui/icons';
import { ZapIcon } from '../../ui/ZapIcon';
import { Link } from '../router/Link';
import type { Theme } from '../theme/ThemePreference';

interface SiteHeaderProps {
  /** Opens the search palette, with the character typed on the field if any. */
  readonly onOpenSearch: (initialQuery: string) => void;
  readonly theme: Theme;
  readonly onToggleTheme: () => void;
}

/** Dark bar on top of every page: logo, tool search (Ctrl K), favourites and theme. */
export function SiteHeader({
  onOpenSearch,
  theme,
  onToggleTheme,
}: SiteHeaderProps): React.JSX.Element {
  // Ctrl K (⌘ K on a Mac) opens the search from anywhere.
  useEffect(() => {
    function handleKey(event: KeyboardEvent): void {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onOpenSearch('');
      }
    }
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
    };
  }, [onOpenSearch]);

  const dark = theme === 'dark';
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link to="/" className="brand" aria-label="zap, accueil">
          <ZapIcon size={30} tone="header" />
          <span className="brand-name">zap</span>
        </Link>
        <div role="search" className="site-search">
          {/* Looks like a field, opens the palette (D-033): typing on it starts the search. */}
          <button
            type="button"
            className="site-search-field"
            aria-haspopup="dialog"
            onClick={() => {
              onOpenSearch('');
            }}
            onKeyDown={(event) => {
              const typed = event.key.length === 1 && !event.ctrlKey && !event.metaKey;
              if (typed && event.key !== ' ') {
                event.preventDefault();
                onOpenSearch(event.key);
              }
            }}
          >
            <Icon name="search" size={20} />
            <span>Chercher un outil ou un format</span>
            <span className="kbd site-search-kbd" aria-hidden="true">
              Ctrl K
            </span>
          </button>
        </div>
        <nav aria-label="Raccourcis" className="site-nav">
          <a className="btn btn-on-header" href="/#favoris">
            <Icon name="star" size={18} />
            <span className="site-nav-label">Favoris</span>
          </a>
          <button
            type="button"
            className="btn btn-on-header btn-icon"
            aria-label={dark ? 'Passer en mode clair' : 'Passer en mode sombre'}
            onClick={onToggleTheme}
          >
            <Icon name={dark ? 'sun' : 'moon'} size={18} />
          </button>
        </nav>
      </div>
    </header>
  );
}
