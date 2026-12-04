import { useEffect, useRef } from 'react';

import { Icon } from '../../ui/icons';
import { ZapIcon } from '../../ui/ZapIcon';
import { Link } from '../router/Link';
import type { Theme } from '../theme/ThemePreference';

interface SiteHeaderProps {
  readonly query: string;
  readonly onQueryChange: (query: string) => void;
  readonly theme: Theme;
  readonly onToggleTheme: () => void;
}

/** Dark bar on top of every page: logo, tool search (Ctrl K), favourites and theme. */
export function SiteHeader({
  query,
  onQueryChange,
  theme,
  onToggleTheme,
}: SiteHeaderProps): React.JSX.Element {
  const search = useRef<HTMLInputElement>(null);

  // Ctrl K (⌘ K on a Mac) jumps to the search field from anywhere.
  useEffect(() => {
    function handleKey(event: KeyboardEvent): void {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        search.current?.focus();
      }
    }
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const dark = theme === 'dark';
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link to="/" className="brand" aria-label="zap, accueil">
          <ZapIcon size={30} tone="header" />
          <span className="brand-name">zap</span>
        </Link>
        <form
          role="search"
          className="site-search"
          onSubmit={(event) => {
            event.preventDefault();
          }}
        >
          <label htmlFor="site-search" className="visually-hidden">
            Chercher un outil
          </label>
          <span className="site-search-icon">
            <Icon name="search" size={20} />
          </span>
          <input
            ref={search}
            id="site-search"
            type="search"
            placeholder="Chercher un outil ou un format"
            autoComplete="off"
            value={query}
            onChange={(event) => {
              onQueryChange(event.target.value);
            }}
          />
          <span className="kbd site-search-kbd" aria-hidden="true">
            Ctrl K
          </span>
        </form>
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
