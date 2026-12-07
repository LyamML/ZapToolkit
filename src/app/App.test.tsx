import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { lazy } from 'react';

import { Catalog } from './catalog/Catalog';
import { FavoritesStore } from './favorites/FavoritesStore';
import { FileHandoff } from './handoff/FileHandoff';
import type { LocalText } from './i18n/Locale';
import { useLocale } from './i18n/LocaleContext';
import { LocalePreference } from './i18n/LocalePreference';
import { LocalHistory } from './local/LocalHistory';
import { navigate } from './router/router';
import { ToolRegistry } from './registry/ToolRegistry';
import { ThemePreference } from './theme/ThemePreference';
import { App } from './App';

function FakeTool({ alias }: { alias: { title: LocalText } }): React.JSX.Element {
  return <h1>{alias.title[useLocale()]}</h1>;
}

const registry = new ToolRegistry([
  {
    id: 'fake',
    aliases: [
      {
        slug: 'fake',
        path: '/test/tool',
        title: { en: 'Test tool', fr: 'Outil de test' },
        description: { en: 'For the tests.', fr: 'Sert aux tests.' },
        preset: 'x',
      },
    ],
    keywords: [],
    page: lazy(() => Promise.resolve({ default: FakeTool })),
  },
  {
    // Where dropped PDF files go (FileHandoff).
    id: 'pdf-organizer',
    aliases: [
      {
        slug: 'pdf-organizer',
        path: '/pdf/organize',
        title: { en: 'Test organizer', fr: 'Organiseur de test' },
        description: { en: 'Takes the dropped PDF files.', fr: 'Reçoit les PDF déposés.' },
        preset: 'x',
      },
    ],
    keywords: [],
    page: lazy(() => Promise.resolve({ default: FakeTool })),
  },
  {
    // Where dropped JSON files go (FileHandoff, D-053 § 6); never in the recent files.
    id: 'json-workshop',
    aliases: [
      {
        slug: 'json-studio',
        path: '/data/json',
        title: { en: 'Test JSON', fr: 'JSON de test' },
        description: { en: 'Takes the dropped JSON files.', fr: 'Reçoit les JSON déposés.' },
        preset: 'x',
      },
    ],
    keywords: [],
    recentFiles: false,
    page: lazy(() => Promise.resolve({ default: FakeTool })),
  },
  {
    // Where dropped images go (FileHandoff, D-050 § 3).
    id: 'image-optimizer',
    aliases: [
      {
        slug: 'image-compress',
        path: '/images/optimize',
        title: { en: 'Test images', fr: 'Images de test' },
        description: { en: 'Takes the dropped images.', fr: 'Reçoit les images déposées.' },
        preset: 'x',
      },
    ],
    keywords: [],
    page: lazy(() => Promise.resolve({ default: FakeTool })),
  },
]);

const catalog = new Catalog([
  {
    id: 'pdf',
    path: '/pdf',
    name: { en: 'PDF', fr: 'PDF' },
    title: { en: 'PDF tools', fr: 'Outils PDF' },
    summary: { en: 'Tools for the tests.', fr: 'Des outils pour les tests.' },
    icon: 'file',
    tint: 'coral',
    shownOnHome: 2,
    tools: [
      {
        id: 'fake',
        name: { en: 'Test tool', fr: 'Outil de test' },
        summary: { en: 'Does nothing, for the tests.', fr: 'Ne fait rien, pour les tests.' },
        icon: 'organize',
        aliases: ['fake'],
        path: '/test/tool',
      },
      {
        id: 'pdf-stamp',
        name: { en: 'Stamp a PDF', fr: 'Tamponner un PDF' },
        summary: {
          en: 'Watermark, page numbers, header, date.',
          fr: 'Filigrane, numéros de page, en-tête, date.',
        },
        icon: 'stamp',
        aliases: ['pdf-watermark'],
      },
      {
        id: 'pdf-sign',
        name: { en: 'Sign a PDF', fr: 'Signer un PDF' },
        summary: {
          en: 'Draw or type a signature, then place it.',
          fr: 'Dessiner ou taper une signature, puis la placer.',
        },
        icon: 'file',
        aliases: ['pdf-sign'],
      },
    ],
  },
]);

interface Stores {
  readonly favorites: FavoritesStore;
  readonly history: LocalHistory;
}

function renderApp(
  options: {
    favorites?: FavoritesStore;
    history?: LocalHistory;
    handoff?: FileHandoff;
    /** The browser's languages, `navigator.languages`. */
    languages?: readonly string[];
  } = {},
): Stores {
  const favorites = options.favorites ?? new FavoritesStore(window.localStorage);
  const history = options.history ?? new LocalHistory(window.localStorage);
  render(
    <App
      registry={registry}
      catalog={catalog}
      favorites={favorites}
      history={history}
      theme={new ThemePreference(window.localStorage, { matches: false })}
      locale={new LocalePreference(window.localStorage, options.languages ?? ['en-US'])}
      handoff={options.handoff ?? new FileHandoff()}
      storage={window.localStorage}
    />,
  );
  return { favorites, history };
}

function sidebar(name = 'Sidebar'): HTMLElement {
  return screen.getByRole('complementary', { name });
}

function trail(): HTMLElement {
  return screen.getByRole('navigation', { name: 'Breadcrumb' });
}

function languageMenu(): HTMLElement {
  return within(screen.getByRole('banner')).getByRole('combobox');
}

describe('App', () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset['theme'];
    document.documentElement.lang = '';
    window.history.replaceState(null, '', '/');
  });

  it('asks what to do with a file, as the page heading', () => {
    renderApp();

    expect(
      screen.getByRole('heading', { level: 1, name: 'What shall we do with this file?' }),
    ).toBeInTheDocument();
  });

  it('has a sidebar, a top bar and a main landmark', () => {
    renderApp();

    expect(sidebar()).toBeInTheDocument();
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(
      within(screen.getByRole('banner')).getByText('Everything stays on this device'),
    ).toBeVisible();
  });

  it('links the logo to the home page', () => {
    renderApp();

    expect(within(sidebar()).getByRole('link', { name: 'zap, home' })).toHaveAttribute('href', '/');
  });

  it('opens a tool page from its address and names the browser tab after it', async () => {
    renderApp();

    act(() => {
      navigate('/test/tool');
    });

    expect(await screen.findByRole('heading', { level: 1, name: 'Test tool' })).toBeInTheDocument();
    expect(document.title).toBe('Test tool – zap');
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('dates a favourite tool from its last visit', async () => {
    const favorites = new FavoritesStore(window.localStorage);
    favorites.add('fake', new Date('2020-01-01T09:00:00'));
    renderApp({ favorites });

    act(() => {
      navigate('/test/tool');
    });
    await screen.findByRole('heading', { level: 1, name: 'Test tool' });

    expect(favorites.list()[0]?.date.getFullYear()).toBeGreaterThan(2020);
  });

  it('remembers the tools opened, for Recent (D-036)', async () => {
    const { history } = renderApp();

    act(() => {
      navigate('/test/tool');
    });
    await screen.findByRole('heading', { level: 1, name: 'Test tool' });

    expect(history.tools.list().map((recent) => recent.tool)).toEqual(['fake']);
  });

  it('says when an address leads nowhere', () => {
    window.history.replaceState(null, '', '/nowhere');

    renderApp();

    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
  });

  it('opens the page of a family from its card on the home page', async () => {
    const user = userEvent.setup();
    renderApp();
    const families = screen.getByRole('region', { name: 'The 3 tools, by family' });

    await user.click(within(families).getByRole('link', { name: /PDF/ }));

    expect(window.location.pathname).toBe('/pdf');
    expect(screen.getByRole('heading', { level: 1, name: 'PDF tools' })).toBeInTheDocument();
    expect(
      within(screen.getByRole('main')).getByRole('button', { name: 'Coming soon' }),
    ).toBeInTheDocument();
    expect(document.title).toBe('PDF – zap');
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('shows where the page is in the top bar, with a way back home', () => {
    window.history.replaceState(null, '', '/pdf');

    renderApp();

    expect(within(trail()).getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
    expect(within(trail()).getByText('PDF')).toHaveAttribute('aria-current', 'page');
  });

  it('unfolds the family of the page shown in the sidebar, and folds it on demand', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/pdf');
    renderApp();
    const fold = within(sidebar()).getByRole('button', { name: 'Fold PDF' });

    expect(fold).toHaveAttribute('aria-expanded', 'true');
    expect(within(sidebar()).getByRole('link', { name: 'Test tool' })).toHaveAttribute(
      'href',
      '/test/tool',
    );

    await user.click(fold);

    expect(within(sidebar()).getByRole('button', { name: 'Unfold PDF' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(within(sidebar()).queryByRole('link', { name: 'Test tool' })).not.toBeInTheDocument();
  });

  it('collapses the sidebar into a rail and remembers it in this browser (D-049)', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole('button', { name: 'Collapse the sidebar' }));

    expect(sidebar()).toHaveClass('is-rail');
    expect(screen.getByRole('button', { name: 'Expand the sidebar' })).toHaveFocus();
    expect(window.localStorage.getItem('zap.sidebar')).toBe('"folded"');

    await user.click(screen.getByRole('button', { name: 'Expand the sidebar' }));

    expect(sidebar()).not.toHaveClass('is-rail');
    expect(window.localStorage.getItem('zap.sidebar')).toBe('"open"');
  });

  it('starts with the rail when it was left collapsed, and widens the page', () => {
    window.localStorage.setItem('zap.sidebar', '"folded"');
    renderApp();

    expect(sidebar()).toHaveClass('is-rail');
    expect(sidebar().parentElement).toHaveClass('is-folded');
  });

  it('keeps the sidebar open when the stored value makes no sense', () => {
    window.localStorage.setItem('zap.sidebar', '"sideways"');
    renderApp();

    expect(sidebar()).not.toHaveClass('is-rail');
  });

  it('forgets the collapsed rail with the other local data', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem('zap.sidebar', '"folded"');
    window.history.replaceState(null, '', '/settings');
    renderApp();

    await user.click(screen.getByRole('button', { name: 'Erase everything' }));
    await user.click(screen.getByRole('button', { name: 'Yes, erase everything' }));

    expect(sidebar()).not.toHaveClass('is-rail');
    expect(window.localStorage.getItem('zap.sidebar')).toBeNull();
  });

  it('adds a tool to the favourites from its tile, and lists it on the home page', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/pdf');
    const { favorites } = renderApp();

    // The tool is both featured and in the grid: either star does.
    const [star] = screen.getAllByRole('button', { name: 'Add Test tool to favorites' });
    await user.click(star ?? document.body);
    expect(screen.getAllByRole('button', { name: 'Remove Test tool from favorites' })).toHaveLength(
      2,
    );
    await user.click(within(trail()).getByRole('link', { name: 'Home' }));

    expect(favorites.has('fake')).toBe(true);
    const panel = screen.getByRole('region', { name: 'Your favorites' });
    expect(within(panel).getByRole('link', { name: /Test tool/ })).toBeInTheDocument();
  });

  it('lists the keyboard shortcuts from the sidebar', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(within(sidebar()).getByRole('link', { name: 'Shortcuts' }));

    expect(window.location.pathname).toBe('/keyboard-shortcuts');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Keyboard shortcuts' }),
    ).toBeInTheDocument();
    expect(document.title).toBe('Keyboard shortcuts – zap');
  });

  it('opens the settings, the recent files and the favourites from the sidebar', async () => {
    const user = userEvent.setup();
    renderApp();

    for (const [link, heading, path] of [
      ['Settings', 'Settings', '/settings'],
      ['Recent', 'Recent', '/recent'],
      ['Favorites', 'Your favorites', '/favorites'],
    ] as const) {
      await user.click(within(sidebar()).getByRole('link', { name: link }));

      expect(window.location.pathname).toBe(path);
      expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
      expect(within(sidebar()).getByRole('link', { name: link })).toHaveAttribute(
        'aria-current',
        'page',
      );
    }
  });

  it('erases everything kept in this browser from the settings', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/settings');
    const favorites = new FavoritesStore(window.localStorage);
    favorites.add('fake', new Date());
    const history = new LocalHistory(window.localStorage);
    history.filesOpened(['a.pdf'], 'fake', new Date());
    renderApp({ favorites, history });
    await user.click(screen.getByRole('button', { name: 'Switch to dark mode' }));

    await user.click(screen.getByRole('button', { name: 'Erase everything' }));
    await user.click(screen.getByRole('button', { name: 'Yes, erase everything' }));

    expect(favorites.list()).toEqual([]);
    expect(history.files.list()).toEqual([]);
    expect(window.localStorage.getItem('zap.theme')).toBeNull();
    expect(screen.getByRole('button', { name: 'Switch to dark mode' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Everything is erased.');
  });

  it('searches every tool in a palette opened from the sidebar', async () => {
    const user = userEvent.setup();
    renderApp();
    const trigger = within(sidebar()).getByRole('button', { name: /Search for a tool/ });

    await user.click(trigger);
    await user.type(screen.getByRole('combobox', { name: 'Search for a tool' }), 'sign');

    expect(screen.getByRole('dialog', { name: 'Search for a tool' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Sign a PDF/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Stamp/ })).not.toBeInTheDocument();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('starts the search with the key typed on the search field', async () => {
    const user = userEvent.setup();
    renderApp();
    within(sidebar())
      .getByRole('button', { name: /Search for a tool/ })
      .focus();

    await user.keyboard('t');

    expect(screen.getByRole('combobox', { name: 'Search for a tool' })).toHaveValue('t');
  });

  it('opens a tool from the palette and leaves the page where it was', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/nowhere');
    renderApp();

    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    await user.type(screen.getByRole('combobox', { name: 'Search for a tool' }), 'test{Enter}');

    expect(window.location.pathname).toBe('/test/tool');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: 'Test tool' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('opens the search palette with Ctrl K, once', () => {
    renderApp();

    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    fireEvent.keyDown(document, { key: 'K', metaKey: true });

    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('combobox', { name: 'Search for a tool' })).toHaveFocus();
  });

  it('switches to the dark theme and remembers it', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole('button', { name: 'Switch to dark mode' }));

    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument();
    expect(window.localStorage.getItem('zap.theme')).toBe('dark');
  });

  it('hands dropped PDF files to the PDF organiser, and remembers their names', async () => {
    const user = userEvent.setup();
    const handoff = new FileHandoff();
    const { history } = renderApp({ handoff });
    const pdf = new File(['%PDF'], 'a.pdf', { type: 'application/pdf' });

    await user.upload(screen.getByTestId('hero-file-input'), pdf);

    expect(window.location.pathname).toBe('/pdf/organize');
    expect(handoff.take()).toEqual([pdf]);
    expect(history.files.list().map((file) => file.name)).toEqual(['a.pdf']);
  });

  it('opens images dropped on the home page in the image tool (D-050 § 3)', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const handoff = new FileHandoff();
    const { history } = renderApp({ handoff });
    const photo = new File(['x'], 'plage.jpg', { type: 'image/jpeg' });

    await user.upload(screen.getByTestId('hero-file-input'), photo);

    expect(window.location.pathname).toBe('/images/optimize');
    expect(handoff.take()).toEqual([photo]);
    expect(history.files.list().map((file) => file.name)).toEqual(['plage.jpg']);
  });

  it('opens a dropped JSON file in the workshop, without keeping its name (D-053 § 5)', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const handoff = new FileHandoff();
    const { history } = renderApp({ handoff });
    const json = new File(['{}'], 'secrets.json', { type: 'application/json' });

    await user.upload(screen.getByTestId('hero-file-input'), json);

    expect(window.location.pathname).toBe('/data/json');
    expect(handoff.take()).toEqual([json]);
    expect(history.files.list()).toEqual([]);
  });

  it('says plainly when no tool opens the file yet', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const { history } = renderApp();

    await user.upload(
      screen.getByTestId('hero-file-input'),
      new File(['x'], 'data.csv', { type: 'text/csv' }),
    );

    expect(screen.getByRole('status')).toHaveTextContent(
      'For now, only PDF files, images and JSON files open from here.',
    );
    expect(window.location.pathname).toBe('/');
    expect(history.files.list()).toEqual([]);
  });

  describe('bottom bar of a phone (D-049)', () => {
    function bottomBar(): HTMLElement {
      return screen.getByRole('navigation', { name: 'Quick access' });
    }

    it('gives Home, Tools, Search, Recent and Settings, in that order', () => {
      renderApp();

      const items = [...bottomBar().querySelectorAll('a, button')];
      const names = items.map((item) => item.getAttribute('aria-label') ?? item.textContent);
      expect(names).toEqual(['Home', 'Tools', 'Search for a tool', 'Recent', 'Settings']);
      expect(within(bottomBar()).getByRole('link', { name: 'Home' })).toHaveAttribute(
        'aria-current',
        'page',
      );
    });

    it('stays on tool pages too, with no families button in the top bar (D-062 § 5)', async () => {
      renderApp();

      act(() => {
        navigate('/test/tool');
      });

      expect(await screen.findByRole('heading', { level: 1, name: 'Test tool' })).toBeVisible();
      expect(bottomBar()).toBeInTheDocument();
      expect(
        within(screen.getByRole('banner')).queryByRole('button', { name: 'Tools' }),
      ).not.toBeInTheDocument();
    });

    it('opens the search palette from its middle button', async () => {
      const user = userEvent.setup();
      renderApp();
      const search = within(bottomBar()).getByRole('button', { name: 'Search for a tool' });

      await user.click(search);

      expect(screen.getByRole('dialog', { name: 'Search for a tool' })).toBeInTheDocument();
      await user.keyboard('{Escape}');
      expect(search).toHaveFocus();
    });

    it('opens the families in a sheet that Escape closes, focus back on Tools', async () => {
      const user = userEvent.setup();
      renderApp();
      const tools = within(bottomBar()).getByRole('button', { name: 'Tools' });
      expect(tools).toHaveAttribute('aria-haspopup', 'dialog');
      expect(tools).toHaveAttribute('aria-expanded', 'false');

      await user.click(tools);

      const sheet = screen.getByRole('dialog', { name: 'Tools' });
      expect(tools).toHaveAttribute('aria-expanded', 'true');
      expect(within(sheet).getByRole('link', { name: /PDF/ })).toHaveAttribute('href', '/pdf');

      await user.keyboard('{Escape}');

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(tools).toHaveFocus();
    });

    it('closes the sheet with its close button too', async () => {
      const user = userEvent.setup();
      renderApp();
      const tools = within(bottomBar()).getByRole('button', { name: 'Tools' });
      await user.click(tools);

      await user.click(
        within(screen.getByRole('dialog', { name: 'Tools' })).getByRole('button', {
          name: 'Close',
        }),
      );

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(tools).toHaveFocus();
    });

    it('keeps Tab inside the sheet', async () => {
      const user = userEvent.setup();
      renderApp();
      await user.click(within(bottomBar()).getByRole('button', { name: 'Tools' }));
      const sheet = screen.getByRole('dialog', { name: 'Tools' });
      const close = within(sheet).getByRole('button', { name: 'Close' });
      const last = within(sheet).getAllByRole('link').at(-1);

      expect(close).toHaveFocus();
      await user.tab({ shift: true });
      expect(last).toHaveFocus();
      await user.tab();
      expect(close).toHaveFocus();
    });

    it('leads to a family and closes the sheet', async () => {
      const user = userEvent.setup();
      renderApp();
      await user.click(within(bottomBar()).getByRole('button', { name: 'Tools' }));

      await user.click(
        within(screen.getByRole('dialog', { name: 'Tools' })).getByRole('link', { name: /PDF/ }),
      );

      expect(window.location.pathname).toBe('/pdf');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByRole('main')).toHaveFocus();
    });

    it('keeps the bottom bar usable above the sheet: Tools closes it again', async () => {
      const user = userEvent.setup();
      renderApp();
      const tools = within(bottomBar()).getByRole('button', { name: 'Tools' });
      await user.click(tools);
      const sheet = screen.getByRole('dialog', { name: 'Tools' });

      const dockedBar = within(sheet).getByRole('navigation', { name: 'Quick access' });
      const dockedTools = within(dockedBar).getByRole('button', { name: 'Tools' });
      expect(dockedTools).toHaveAttribute('aria-expanded', 'true');
      await user.click(dockedTools);

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(tools).toHaveFocus();
    });

    it('searches from the bar under the sheet, focus back on the bar afterwards', async () => {
      const user = userEvent.setup();
      renderApp();
      await user.click(within(bottomBar()).getByRole('button', { name: 'Tools' }));
      const dockedBar = within(screen.getByRole('dialog', { name: 'Tools' })).getByRole(
        'navigation',
        { name: 'Quick access' },
      );

      await user.click(within(dockedBar).getByRole('button', { name: 'Search for a tool' }));

      expect(screen.getByRole('dialog', { name: 'Search for a tool' })).toBeInTheDocument();
      expect(screen.queryByRole('dialog', { name: 'Tools' })).not.toBeInTheDocument();
      await user.keyboard('{Escape}');
      expect(within(bottomBar()).getByRole('button', { name: 'Search for a tool' })).toHaveFocus();
    });

    it('closes the sheet from a link of the bar under it, even to the page shown', async () => {
      const user = userEvent.setup();
      renderApp();
      const tools = within(bottomBar()).getByRole('button', { name: 'Tools' });
      await user.click(tools);
      const dockedBar = within(screen.getByRole('dialog', { name: 'Tools' })).getByRole(
        'navigation',
        { name: 'Quick access' },
      );

      await user.click(within(dockedBar).getByRole('link', { name: 'Home' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(tools).toHaveFocus();
    });

    it('gives the focus back to Tools when the family chosen is the page shown', async () => {
      const user = userEvent.setup();
      window.history.replaceState(null, '', '/pdf');
      renderApp();
      const tools = within(bottomBar()).getByRole('button', { name: 'Tools' });
      await user.click(tools);

      await user.click(
        within(screen.getByRole('dialog', { name: 'Tools' })).getByRole('link', { name: /PDF/ }),
      );

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(tools).toHaveFocus();
    });

    it('lets the new page take the focus when the address changes under the sheet', async () => {
      const user = userEvent.setup();
      renderApp();
      await user.click(within(bottomBar()).getByRole('button', { name: 'Tools' }));

      // The browser's Back button, or any change of address.
      act(() => {
        navigate('/pdf');
      });

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByRole('main')).toHaveFocus();
    });

    it('closes the sheet once the window grows to a computer width', async () => {
      const user = userEvent.setup();
      const listeners = new Set<() => void>();
      const query = {
        matches: false,
        addEventListener: (_: string, listener: () => void) => listeners.add(listener),
        removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
      };
      vi.stubGlobal('matchMedia', (media: string) =>
        media === '(min-width: 900px)' ? query : { ...query, matches: false },
      );
      try {
        renderApp();
        await user.click(within(bottomBar()).getByRole('button', { name: 'Tools' }));
        expect(screen.getByRole('dialog', { name: 'Tools' })).toBeInTheDocument();

        query.matches = true;
        act(() => {
          for (const listener of listeners) {
            listener();
          }
        });

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('opens the families from a tool page too, the bar docked under the sheet', async () => {
      const user = userEvent.setup();
      window.history.replaceState(null, '', '/test/tool');
      renderApp();
      await screen.findByRole('heading', { level: 1, name: 'Test tool' });

      const banner = screen.getByRole('banner');
      expect(within(banner).getByRole('link', { name: 'zap, home' })).toHaveAttribute('href', '/');

      const tools = within(bottomBar()).getByRole('button', { name: 'Tools' });
      expect(tools).toHaveAttribute('aria-expanded', 'false');
      await user.click(tools);
      const sheet = screen.getByRole('dialog', { name: 'Tools' });
      expect(tools).toHaveAttribute('aria-expanded', 'true');
      expect(within(sheet).getByRole('navigation', { name: 'Quick access' })).toBeInTheDocument();
      await user.keyboard('{Escape}');
      expect(tools).toHaveFocus();
    });

    it('speaks French', () => {
      renderApp({ languages: ['fr-FR'] });

      const nav = screen.getByRole('navigation', { name: 'Accès rapide' });
      expect(within(nav).getByRole('link', { name: 'Accueil' })).toBeInTheDocument();
      expect(within(nav).getByRole('button', { name: 'Outils' })).toBeInTheDocument();
      expect(within(nav).getByRole('button', { name: 'Chercher un outil' })).toBeInTheDocument();
      expect(within(nav).getByRole('link', { name: 'Récents' })).toBeInTheDocument();
      expect(within(nav).getByRole('link', { name: 'Paramètres' })).toBeInTheDocument();
    });
  });

  describe('language (D-042)', () => {
    it('speaks English to a browser in another language', () => {
      renderApp({ languages: ['de-DE'] });

      expect(languageMenu()).toHaveValue('en');
      expect(sidebar('Sidebar')).toBeInTheDocument();
    });

    it('starts in French for a French browser', () => {
      renderApp({ languages: ['fr-FR', 'en'] });

      expect(
        screen.getByRole('heading', { level: 1, name: 'Qu’est-ce qu’on fait de ce fichier ?' }),
      ).toBeInTheDocument();
      expect(screen.getByRole('combobox', { name: 'Langue' })).toHaveValue('fr');
      expect(window.localStorage.getItem('zap.locale')).toBeNull();
    });

    it('switches language from the top bar menu, and remembers it', async () => {
      const user = userEvent.setup();
      renderApp();

      await user.selectOptions(screen.getByRole('combobox', { name: 'Language' }), 'fr');

      expect(
        screen.getByRole('heading', { level: 1, name: 'Qu’est-ce qu’on fait de ce fichier ?' }),
      ).toBeInTheDocument();
      expect(
        within(sidebar('Barre latérale')).getByRole('link', { name: 'Accueil' }),
      ).toBeVisible();
      expect(screen.getByRole('combobox', { name: 'Langue' })).toHaveValue('fr');
      expect(document.documentElement.lang).toBe('fr');
      expect(window.localStorage.getItem('zap.locale')).toBe('fr');

      await user.selectOptions(screen.getByRole('combobox', { name: 'Langue' }), 'en');

      expect(document.documentElement.lang).toBe('en');
      expect(window.localStorage.getItem('zap.locale')).toBe('en');
      expect(sidebar('Sidebar')).toBeInTheDocument();
    });

    it('keeps the language chosen over the browser’s on the next visit', () => {
      window.localStorage.setItem('zap.locale', 'fr');

      renderApp({ languages: ['en-US'] });

      expect(screen.getByRole('combobox', { name: 'Langue' })).toHaveValue('fr');
    });

    it('names the browser tab in the language of the page', async () => {
      const user = userEvent.setup();
      window.history.replaceState(null, '', '/test/tool');
      renderApp();
      await screen.findByRole('heading', { level: 1, name: 'Test tool' });
      expect(document.title).toBe('Test tool – zap');

      await user.selectOptions(languageMenu(), 'fr');

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Outil de test' }),
      ).toBeInTheDocument();
      expect(document.title).toBe('Outil de test – zap');
    });

    it('names the site’s own pages and families in the language of the page', async () => {
      const user = userEvent.setup();
      window.history.replaceState(null, '', '/settings');
      renderApp();
      expect(document.title).toBe('Settings – zap');

      await user.selectOptions(languageMenu(), 'fr');

      expect(document.title).toBe('Paramètres – zap');
      expect(
        within(screen.getByRole('navigation', { name: 'Fil d’Ariane' })).getByText('Paramètres'),
      ).toHaveAttribute('aria-current', 'page');
    });

    it('forgets the language chosen when everything is erased', async () => {
      const user = userEvent.setup();
      window.history.replaceState(null, '', '/settings');
      renderApp({ languages: ['en-US'] });
      await user.selectOptions(languageMenu(), 'fr');

      await user.click(screen.getByRole('button', { name: 'Tout effacer' }));
      await user.click(screen.getByRole('button', { name: 'Oui, tout effacer' }));

      expect(window.localStorage.getItem('zap.locale')).toBeNull();
      expect(languageMenu()).toHaveValue('en');
      expect(document.documentElement.lang).toBe('en');
      expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
    });
  });
});
