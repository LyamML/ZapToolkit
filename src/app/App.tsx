import { Suspense, useCallback, useEffect, useRef, useState } from 'react';

import { toolRegistry } from '../tools';
import type { Catalog } from './catalog/Catalog';
import { catalog as siteCatalog } from './catalog/catalogData';
import { FavoritesContext } from './favorites/favoritesContext';
import { FavoritesStore } from './favorites/FavoritesStore';
import { fileHandoff as siteHandoff, toolPathFor, type FileHandoff } from './handoff/FileHandoff';
import { CategoryPage } from './home/CategoryPage';
import { HomePage } from './home/HomePage';
import type { ToolRegistry } from './registry/ToolRegistry';
import { Link } from './router/Link';
import { navigate, usePathname } from './router/router';
import { SearchPalette } from './search/SearchPalette';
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
  const main = useRef<HTMLElement>(null);
  const firstRender = useRef(true);
  /** Where the focus goes back when the search palette closes. */
  const beforeSearch = useRef<Element | null>(null);
  const [favorites] = useState(() => favoritesStore ?? FavoritesStore.forBrowser());
  const [preference] = useState(() => themePreference ?? ThemePreference.forBrowser());
  const [theme, setTheme] = useState(() => preference.current());
  const [search, setSearch] = useState<{ open: boolean; initialQuery: string }>({
    open: false,
    initialQuery: '',
  });
  const match = registry.resolve(pathname);
  const category = catalog.findCategoryByPath(pathname);
  const isHome = pathname === '/';

  useEffect(() => {
    const title =
      match?.alias.title ??
      category?.name ??
      (pathname === SHORTCUTS_PATH ? SHORTCUTS_TITLE : undefined);
    document.title = title === undefined ? SITE_NAME : `${title} – ${SITE_NAME}`;
    if (match !== undefined) {
      favorites.touch(match.tool.id, new Date());
    }
  }, [match, category, pathname, favorites]);

  // After a navigation, move focus to the new page so screen readers announce it.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    main.current?.focus();
  }, [pathname]);

  const openSearch = useCallback((initialQuery: string): void => {
    if (beforeSearch.current !== null) {
      return; // Already open.
    }
    beforeSearch.current = document.activeElement ?? document.body;
    setSearch({ open: true, initialQuery });
  }, []);

  // Give the focus back once the palette has left the page: while the modal window is
  // open, the rest of the page is inert and the browser refuses to focus it.
  useEffect(() => {
    if (search.open || beforeSearch.current === null) {
      return;
    }
    const target = beforeSearch.current;
    beforeSearch.current = null;
    if (target instanceof HTMLElement && target.isConnected) {
      target.focus();
    }
  }, [search.open]);

  function closeSearch(): void {
    setSearch({ open: false, initialQuery: '' });
  }

  function openTool(path: string): void {
    // The new page takes the focus: nothing to give back.
    beforeSearch.current = null;
    closeSearch();
    navigate(path);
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
    content = <HomePage catalog={catalog} favorites={favorites} onFiles={openFiles} />;
  } else if (category !== undefined) {
    content = <CategoryPage category={category} />;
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
      <SiteHeader onOpenSearch={openSearch} theme={theme} onToggleTheme={toggleTheme} />
      <main id="contenu" ref={main} tabIndex={-1}>
        {content}
      </main>
      <SiteFooter />
      <SearchPalette
        catalog={catalog}
        open={search.open}
        initialQuery={search.initialQuery}
        onClose={closeSearch}
        onOpenTool={openTool}
      />
    </FavoritesContext>
  );
}
