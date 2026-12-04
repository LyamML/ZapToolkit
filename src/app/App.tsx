import { Suspense, useEffect, useRef, useState } from 'react';

import { toolRegistry } from '../tools';
import type { Catalog } from './catalog/Catalog';
import { catalog as siteCatalog } from './catalog/catalogData';
import { FavoritesContext } from './favorites/favoritesContext';
import { FavoritesStore } from './favorites/FavoritesStore';
import { fileHandoff as siteHandoff, toolPathFor, type FileHandoff } from './handoff/FileHandoff';
import { HomePage } from './home/HomePage';
import type { ToolRegistry } from './registry/ToolRegistry';
import { Link } from './router/Link';
import { navigate, usePathname, useSearchParam } from './router/router';
import {
  KeyboardShortcutsPage,
  SHORTCUTS_PATH,
  SHORTCUTS_TITLE,
} from './shell/KeyboardShortcutsPage';
import { SiteFooter } from './shell/SiteFooter';
import { SiteHeader } from './shell/SiteHeader';
import { ThemePreference } from './theme/ThemePreference';

const SITE_NAME = 'zap';
const NO_TOOL_YET = 'Pour l’instant, seuls les PDF s’ouvrent depuis ici.';

function NotFound(): React.JSX.Element {
  return (
    <div className="not-found">
      <h1>Page introuvable</h1>
      <p>
        Cette adresse ne mène à aucun outil. <Link to="/">Retour à l’accueil</Link>
      </p>
    </div>
  );
}

interface AppProps {
  readonly registry?: ToolRegistry;
  readonly catalog?: Catalog;
  readonly favorites?: FavoritesStore;
  readonly theme?: ThemePreference;
  readonly handoff?: FileHandoff;
}

export function App({
  registry = toolRegistry,
  catalog = siteCatalog,
  favorites: favoritesStore,
  theme: themePreference,
  handoff = siteHandoff,
}: AppProps): React.JSX.Element {
  const pathname = usePathname();
  const family = useSearchParam('famille');
  const main = useRef<HTMLElement>(null);
  const firstRender = useRef(true);
  /** Set when typing in the search field leads back home: the field keeps the focus. */
  const keepFocus = useRef(false);
  const [favorites] = useState(() => favoritesStore ?? FavoritesStore.forBrowser());
  const [preference] = useState(() => themePreference ?? ThemePreference.forBrowser());
  const [theme, setTheme] = useState(() => preference.current());
  const [query, setQuery] = useState('');
  const match = registry.resolve(pathname);
  const isHome = pathname === '/';

  useEffect(() => {
    const title = match?.alias.title ?? (pathname === SHORTCUTS_PATH ? SHORTCUTS_TITLE : undefined);
    document.title = title === undefined ? SITE_NAME : `${title} – ${SITE_NAME}`;
    if (match !== undefined) {
      favorites.touch(match.tool.id, new Date());
    }
  }, [match, pathname, favorites]);

  // After a navigation, move focus to the new page so screen readers announce it.
  useEffect(() => {
    if (firstRender.current || keepFocus.current) {
      firstRender.current = false;
      keepFocus.current = false;
      return;
    }
    main.current?.focus();
  }, [pathname]);

  function changeQuery(value: string): void {
    setQuery(value);
    if (!isHome) {
      keepFocus.current = true;
      navigate('/');
    }
  }

  function toggleTheme(): void {
    setTheme(preference.toggle());
    preference.apply(document.documentElement);
  }

  function openFiles(files: File[]): string | undefined {
    const path = toolPathFor(files);
    if (path === undefined) {
      return NO_TOOL_YET;
    }
    handoff.offer(files);
    navigate(path);
    return undefined;
  }

  let content: React.JSX.Element;
  if (match !== undefined) {
    const Page = match.tool.page;
    content = (
      <Suspense fallback={<p className="loading">Chargement de l’outil…</p>}>
        <Page alias={match.alias} />
      </Suspense>
    );
  } else if (isHome) {
    content = (
      <HomePage
        catalog={catalog}
        favorites={favorites}
        query={query}
        family={family}
        onFiles={openFiles}
      />
    );
  } else if (pathname === SHORTCUTS_PATH) {
    content = <KeyboardShortcutsPage />;
  } else {
    content = <NotFound />;
  }

  return (
    <FavoritesContext value={favorites}>
      <a className="skip-link" href="#contenu">
        Aller au contenu
      </a>
      <SiteHeader
        query={query}
        onQueryChange={changeQuery}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
      <main id="contenu" ref={main} tabIndex={-1}>
        {content}
      </main>
      <SiteFooter />
    </FavoritesContext>
  );
}
