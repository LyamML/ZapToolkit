import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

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
import { clearToolData } from './local/toolData';
import { FavoritesPage } from './pages/FavoritesPage';
import { RecentsPage } from './pages/RecentsPage';
import { SettingsPage } from './pages/SettingsPage';
import type { ToolRegistry } from './registry/ToolRegistry';
import { Link } from './router/Link';
import { isQuietChange, navigate, usePathname } from './router/router';
import { SearchPalette } from './search/SearchPalette';
import { KeyboardShortcutsPage } from './shell/KeyboardShortcutsPage';
import { FAVORITES_PATH, RECENTS_PATH, SETTINGS_PATH, SHORTCUTS_PATH } from './shell/paths';
import { Sidebar } from './shell/Sidebar';
import { MobileNav } from './shell/MobileNav';
import { sidebarFolding } from './shell/sidebarFolding';
import { ToolShellContext, type ToolShell } from './shell/ToolShellContext';
import { ToolsSheet } from './shell/ToolsSheet';
import { TopBar, type Crumb } from './shell/TopBar';
import { ThemePreference } from './theme/ThemePreference';
import { ToolErrorBoundary } from '../ui/ToolErrorBoundary';

const SITE_NAME = 'zap';

/** From this width the sidebar replaces the bottom bar and its sheet (shell.css). */
const WIDE_SCREEN = '(min-width: 900px)';

const messages = defineMessages({
  en: {
    home: 'Home',
    noToolYet: 'For now, only PDF files, images, JSON and data files open from here.',
    notFound: 'Page not found',
    notFoundText: 'This address leads to no tool.',
    backHome: 'Back to the home page',
    loading: 'Loading the tool…',
    toolFailed: 'This tool stopped on an error. Reload the page to start again.',
    reload: 'Reload the page',
    skipLink: 'Skip to content',
  },
  fr: {
    home: 'Accueil',
    noToolYet:
      'Pour l’instant, seuls les PDF, les images, les JSON et les fichiers de données s’ouvrent depuis ici.',
    notFound: 'Page introuvable',
    notFoundText: 'Cette adresse ne mène à aucun outil.',
    backHome: 'Retour à l’accueil',
    loading: 'Chargement de l’outil…',
    toolFailed: 'Cet outil s’est arrêté sur une erreur. Recharge la page pour recommencer.',
    reload: 'Recharger la page',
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
  /** The search button of the bottom bar: the focus goes back there after a search
   *  opened from the sheet, whose copy of the bar is gone by then. */
  const barSearch = useRef<HTMLButtonElement>(null);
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
  // A tool with a document open asks for the rail (D-059): `true` folds the sidebar for that
  // page without touching the stored choice; the "Unfold" button then gives it back.
  const [rail, setRail] = useState<{ path: string; on: boolean } | null>(null);
  const railForced = rail !== null && rail.path === pathname && rail.on;
  const sidebarFolded = folded || railForced;
  // The sheet of families (phone) remembers the page it was opened on: it closes on
  // navigation.
  const [sheetPath, setSheetPath] = useState<string | null>(null);
  const sheetOpen = sheetPath === pathname;
  const [theme, setTheme] = useState(() => preference.current());
  const [search, setSearch] = useState<{
    open: boolean;
    initialQuery: string;
    returnFocusTo?: HTMLElement | null;
  }>({ open: false, initialQuery: '' });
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
    // A tool that names its mode in the address keeps the focus on its mode switch.
    if (isQuietChange(pathname)) {
      return;
    }
    main.current?.focus();
  }, [pathname]);

  const openSearch = useCallback((initialQuery: string): void => {
    // Already open: leave it as it is.
    setSearch((shown) => (shown.open ? shown : { open: true, initialQuery }));
  }, []);

  // Ctrl K (⌘ K on a Mac) opens the search from anywhere.
  useEffect(() => {
    function handleKey(event: KeyboardEvent): void {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        openSearch('');
      }
    }
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
    };
  }, [openSearch]);

  // The sheet is a phone's: it closes once the window grows to a computer's width.
  useEffect(() => {
    if (!sheetOpen || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const wide = window.matchMedia(WIDE_SCREEN);
    function closeWhenWide(): void {
      if (wide.matches) {
        setSheetPath(null);
      }
    }
    closeWhenWide();
    wide.addEventListener('change', closeWhenWide);
    return () => {
      wide.removeEventListener('change', closeWhenWide);
    };
  }, [sheetOpen]);

  function toggleSheet(): void {
    setSheetPath(sheetOpen ? null : pathname);
  }

  const closeSheet = useCallback((): void => {
    setSheetPath(null);
  }, []);

  /** Search from the copy of the bottom bar in the sheet: the sheet gives way. */
  function searchFromSheet(): void {
    setSheetPath(null);
    setSearch({ open: true, initialQuery: '', returnFocusTo: barSearch.current });
  }

  function closeSearch(): void {
    setSearch({ open: false, initialQuery: '' });
  }

  function openTool(path: string): void {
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

  function toggleSidebar(): void {
    if (railForced) {
      setRail({ path: pathname, on: false });
      return;
    }
    folding.set(!folded);
  }

  function openFiles(files: File[]): string | undefined {
    const path = toolPathFor(files);
    if (path === undefined) {
      return t.noToolYet;
    }
    const tool = registry.resolve(path)?.tool;
    // A tool may keep its files out of the recent files (a JSON may hold secrets, D-053 § 5).
    if (tool !== undefined && tool.recentFiles !== false) {
      history.filesOpened(
        files.map((file) => file.name),
        tool.id,
        new Date(),
      );
    }
    handoff.offer(files);
    navigate(path);
    return undefined;
  }

  /** Settings, "Erase everything": everything Zap keeps in this browser. */
  function eraseLocalData(): void {
    clearToolData(storage ?? window.localStorage);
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

  const toolId = match?.tool.id;
  const keepsRecentFiles = match?.tool.recentFiles !== false;
  const toolShell = useMemo<ToolShell>(
    () => ({
      requestRail: (active) => {
        setRail((current) =>
          // Once the user unfolded the sidebar on this page, it stays unfolded.
          active ? (current?.path === pathname ? current : { path: pathname, on: true }) : null,
        );
      },
      fileOpened: (name) => {
        if (toolId !== undefined && keepsRecentFiles) {
          history.filesOpened([name], toolId, new Date());
        }
      },
    }),
    [pathname, toolId, keepsRecentFiles, history],
  );

  const home: Crumb = { label: t.home, to: '/' };

  let content: React.JSX.Element;
  // Tool pages show their own breadcrumb, in their band.
  let trail: readonly Crumb[] = [];
  if (match !== undefined) {
    const Page = match.tool.page;
    content = (
      <ToolShellContext value={toolShell}>
        <ToolErrorBoundary resetKey={pathname} message={t.toolFailed} reload={t.reload}>
          <Suspense fallback={<p className="loading">{t.loading}</p>}>
            <Page alias={match.alias} />
          </Suspense>
        </ToolErrorBoundary>
      </ToolShellContext>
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

  const shellClass = sidebarFolded ? 'shell is-folded' : 'shell';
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
            folded={sidebarFolded}
            onToggle={toggleSidebar}
          />
          <div className="shell-main">
            <TopBar
              trail={trail}
              theme={theme}
              onToggleTheme={toggleTheme}
              onChangeLocale={changeLocale}
            />
            <main id="content" ref={main} tabIndex={-1}>
              {content}
            </main>
          </div>
          {/* On every page of a phone, tool pages included (D-062 § 5). */}
          <MobileNav
            pathname={pathname}
            toolsOpen={sheetOpen}
            onToggleTools={toggleSheet}
            onOpenSearch={() => {
              openSearch('');
            }}
            searchRef={barSearch}
          />
        </div>
        <ToolsSheet
          catalog={catalog}
          open={sheetOpen}
          onClose={closeSheet}
          dock={
            <MobileNav
              pathname={pathname}
              toolsOpen
              onToggleTools={closeSheet}
              onOpenSearch={searchFromSheet}
              onNavigate={closeSheet}
            />
          }
        />
        <SearchPalette
          catalog={catalog}
          pagesOf={registry.pagesOf}
          open={search.open}
          initialQuery={search.initialQuery}
          onClose={closeSearch}
          onOpenTool={openTool}
          returnFocusTo={search.returnFocusTo}
        />
      </FavoritesContext>
    </LocaleContext>
  );
}
