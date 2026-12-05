import { Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { toolRegistry } from '../tools';
import type { Catalog } from './catalog/Catalog';
import { catalog as siteCatalog } from './catalog/catalogData';
import { FavoritesContext } from './favorites/favoritesContext';
import { FavoritesStore } from './favorites/FavoritesStore';
import { fileHandoff as siteHandoff, toolPathFor, type FileHandoff } from './handoff/FileHandoff';
import { CategoryPage } from './category/CategoryPage';
import { HomePage } from './home/HomePage';
import type { Locale } from './i18n/Locale';
import { LocaleContext } from './i18n/LocaleContext';
import { LocalePreference } from './i18n/LocalePreference';
import { defineMessages } from './i18n/translations';
import { LocalHistory } from './local/LocalHistory';
import { FavoritesPage } from './pages/FavoritesPage';
import { RecentsPage } from './pages/RecentsPage';
import { SettingsPage } from './pages/SettingsPage';
import type { ToolRegistry } from './registry/ToolRegistry';
import { Link } from './router/Link';
import { navigate, usePathname } from './router/router';
import { SearchPalette } from './search/SearchPalette';
import { KeyboardShortcutsPage } from './shell/KeyboardShortcutsPage';
import { FAVORITES_PATH, RECENTS_PATH, SETTINGS_PATH, SHORTCUTS_PATH } from './shell/paths';
import { Sidebar } from './shell/Sidebar';
import { isNarrowScreen, sidebarFolding } from './shell/sidebarFolding';
import { TopBar, type Crumb } from './shell/TopBar';
import { ThemePreference } from './theme/ThemePreference';

const SITE_NAME = 'zap';

const messages = defineMessages({
  en: {
    home: 'Home',
    noToolYet: 'For now, only PDF files open from here.',
    notFound: 'Page not found',
    notFoundText: 'This address leads to no tool.',
    backHome: 'Back to the home page',
    loading: 'Loading the tool…',
    skipLink: 'Skip to content',
  },
  fr: {
    home: 'Accueil',
    noToolYet: 'Pour l’instant, seuls les PDF s’ouvrent depuis ici.',
    notFound: 'Page introuvable',
    notFoundText: 'Cette adresse ne mène à aucun outil.',
    backHome: 'Retour à l’accueil',
    loading: 'Chargement de l’outil…',
    skipLink: 'Aller au contenu',
  },
});

/** The site's own pages, with their title. */
const PAGE_TITLES = defineMessages<Readonly<Partial<Record<string, string>>>>({
  en: {
    [SHORTCUTS_PATH]: 'Keyboard shortcuts',
    [RECENTS_PATH]: 'Recent',
    [FAVORITES_PATH]: 'Favorites',
    [SETTINGS_PATH]: 'Settings',
  },
  fr: {
    [SHORTCUTS_PATH]: 'Raccourcis clavier',
    [RECENTS_PATH]: 'Récents',
    [FAVORITES_PATH]: 'Favoris',
    [SETTINGS_PATH]: 'Paramètres',
  },
});

type AppMessages = (typeof messages)[Locale];

function NotFound({ t }: { readonly t: AppMessages }): React.JSX.Element {
  return (
    <div className="page page-narrow">
      <h1 className="page-title">{t.notFound}</h1>
      <p>
        {t.notFoundText} <Link to="/">{t.backHome}</Link>
      </p>
    </div>
  );
}

interface AppProps {
  readonly registry?: ToolRegistry;
  readonly catalog?: Catalog;
  readonly favorites?: FavoritesStore;
  readonly history?: LocalHistory;
  readonly theme?: ThemePreference;
  readonly locale?: LocalePreference;
  readonly handoff?: FileHandoff;
  /** Where the sidebar keeps its folded state; the browser's localStorage by default. */
  readonly storage?: Storage;
}

export function App({
  registry = toolRegistry,
  catalog = siteCatalog,
  favorites: favoritesStore,
  history: historyStore,
  theme: themePreference,
  locale: localePreference,
  handoff = siteHandoff,
  storage,
}: AppProps): React.JSX.Element {
  const pathname = usePathname();
  const main = useRef<HTMLElement>(null);
  const firstRender = useRef(true);
  /** Where the focus goes back when the search palette closes. */
  const beforeSearch = useRef<Element | null>(null);
  const [favorites] = useState(() => favoritesStore ?? FavoritesStore.forBrowser());
  const [history] = useState(() => historyStore ?? LocalHistory.forBrowser());
  const [preference] = useState(() => themePreference ?? ThemePreference.forBrowser());
  const [languages] = useState(() => localePreference ?? LocalePreference.forBrowser());
  const [locale, setLocale] = useState(() => languages.current());
  const t = messages[locale];
  const [folding] = useState(() => sidebarFolding(storage ?? window.localStorage));
  const folded = useSyncExternalStore(
    useCallback((listener: () => void) => folding.subscribe(listener), [folding]),
    () => folding.get(),
  );
  // The drawer (phone) remembers the page it was opened on: it closes on navigation.
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const drawerOpen = drawerPath === pathname;
  const [theme, setTheme] = useState(() => preference.current());
  const [search, setSearch] = useState<{ open: boolean; initialQuery: string }>({
    open: false,
    initialQuery: '',
  });
  const match = registry.resolve(pathname);
  const category = catalog.findCategoryByPath(pathname);
  const pageTitle = PAGE_TITLES[locale][pathname];
  const isHome = pathname === '/';
  const currentFamily =
    category?.id ??
    (match === undefined ? undefined : catalog.findTool(match.tool.id)?.category.id);

  useEffect(() => {
    const title = match?.alias.title[locale] ?? category?.name[locale] ?? pageTitle;
    document.title = title === undefined ? SITE_NAME : `${title} – ${SITE_NAME}`;
  }, [match, category, pageTitle, locale]);

  useEffect(() => {
    if (match !== undefined) {
      const now = new Date();
      favorites.touch(match.tool.id, now);
      history.toolOpened(match.tool.id, now);
    }
  }, [match, favorites, history]);

  // After a navigation, move focus to the new page, so screen readers announce it.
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

  // Ctrl K (⌘ K on a Mac) opens the search from anywhere; Escape closes the drawer.
  useEffect(() => {
    function handleKey(event: KeyboardEvent): void {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        openSearch('');
      } else if (event.key === 'Escape') {
        setDrawerPath(null);
      }
    }
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
    };
  }, [openSearch]);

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

  function changeLocale(chosen: Locale): void {
    setLocale(languages.choose(chosen));
    languages.apply(document.documentElement);
  }

  function openSidebar(): void {
    if (isNarrowScreen()) {
      setDrawerPath(pathname);
    } else {
      folding.set(false);
    }
  }

  function closeSidebar(): void {
    if (isNarrowScreen()) {
      setDrawerPath(null);
    } else {
      folding.set(true);
    }
  }

  function openFiles(files: File[]): string | undefined {
    const path = toolPathFor(files);
    if (path === undefined) {
      return t.noToolYet;
    }
    const tool = registry.resolve(path)?.tool.id;
    if (tool !== undefined) {
      history.filesOpened(
        files.map((file) => file.name),
        tool,
        new Date(),
      );
    }
    handoff.offer(files);
    navigate(path);
    return undefined;
  }

  /** Settings, "Erase everything": everything Zap keeps in this browser. */
  function eraseLocalData(): void {
    favorites.clear();
    history.clear();
    folding.clear();
    preference.reset();
    preference.apply(document.documentElement);
    setTheme(preference.current());
    languages.reset();
    languages.apply(document.documentElement);
    setLocale(languages.current());
  }

  const home: Crumb = { label: t.home, to: '/' };

  let content: React.JSX.Element;
  // Tool pages show their own breadcrumb, in their band.
  let trail: readonly Crumb[] = [];
  if (match !== undefined) {
    const Page = match.tool.page;
    content = (
      <Suspense fallback={<p className="loading">{t.loading}</p>}>
        <Page alias={match.alias} />
      </Suspense>
    );
  } else if (isHome) {
    trail = [{ label: t.home }];
    content = (
      <HomePage catalog={catalog} favorites={favorites} history={history} onFiles={openFiles} />
    );
  } else if (category !== undefined) {
    trail = [home, { label: category.name[locale] }];
    // Keyed: the filter and the sort start afresh on each family.
    content = (
      <CategoryPage key={category.id} category={category} catalog={catalog} history={history} />
    );
  } else if (pageTitle !== undefined) {
    trail = [home, { label: pageTitle }];
    if (pathname === SETTINGS_PATH) {
      content = <SettingsPage history={history} favorites={favorites} onErase={eraseLocalData} />;
    } else if (pathname === RECENTS_PATH) {
      content = <RecentsPage catalog={catalog} history={history} />;
    } else if (pathname === FAVORITES_PATH) {
      content = <FavoritesPage catalog={catalog} favorites={favorites} />;
    } else {
      content = <KeyboardShortcutsPage />;
    }
  } else {
    trail = [home];
    content = <NotFound t={t} />;
  }

  const shellClass = ['shell', folded && 'is-folded', drawerOpen && 'is-drawer-open']
    .filter(Boolean)
    .join(' ');
  return (
    <LocaleContext value={locale}>
      <FavoritesContext value={favorites}>
        <a className="skip-link" href="#content">
          {t.skipLink}
        </a>
        <div className={shellClass}>
          <Sidebar
            catalog={catalog}
            pathname={pathname}
            currentFamily={currentFamily}
            onOpenSearch={openSearch}
            onCollapse={closeSidebar}
          />
          {drawerOpen && (
            <div
              className="shell-scrim"
              aria-hidden="true"
              onClick={() => {
                setDrawerPath(null);
              }}
            />
          )}
          <div className="shell-main">
            <TopBar
              trail={trail}
              theme={theme}
              onToggleTheme={toggleTheme}
              onChangeLocale={changeLocale}
              onOpenSidebar={openSidebar}
            />
            <main id="content" ref={main} tabIndex={-1}>
              {content}
            </main>
          </div>
        </div>
        <SearchPalette
          catalog={catalog}
          open={search.open}
          initialQuery={search.initialQuery}
          onClose={closeSearch}
          onOpenTool={openTool}
        />
      </FavoritesContext>
    </LocaleContext>
  );
}
