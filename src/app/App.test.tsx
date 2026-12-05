import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { lazy } from 'react';

import { Catalog } from './catalog/Catalog';
import { FavoritesStore } from './favorites/FavoritesStore';
import { FileHandoff } from './handoff/FileHandoff';
import { LocalHistory } from './local/LocalHistory';
import { navigate } from './router/router';
import { ToolRegistry } from './registry/ToolRegistry';
import { ThemePreference } from './theme/ThemePreference';
import { App } from './App';

function FakeTool({ alias }: { alias: { title: string } }): React.JSX.Element {
  return <h1>{alias.title}</h1>;
}

const registry = new ToolRegistry([
  {
    id: 'fake',
    aliases: [
      {
        slug: 'fake',
        path: '/test/outil',
        title: 'Outil de test',
        description: 'Sert aux tests.',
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
        path: '/pdf/organiser',
        title: 'Organiseur de test',
        description: 'Reçoit les PDF déposés.',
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
    name: 'PDF',
    icon: 'file',
    tint: 'coral',
    shownOnHome: 2,
    tools: [
      {
        id: 'fake',
        name: 'Outil de test',
        icon: 'organize',
        aliases: ['fake'],
        path: '/test/outil',
      },
      { id: 'pdf-stamp', name: 'Tamponner un PDF', icon: 'stamp', aliases: ['pdf-watermark'] },
      { id: 'pdf-sign', name: 'Signer un PDF', icon: 'file', aliases: ['pdf-sign'] },
    ],
  },
]);

interface Stores {
  readonly favorites: FavoritesStore;
  readonly history: LocalHistory;
}

function renderApp(
  options: { favorites?: FavoritesStore; history?: LocalHistory; handoff?: FileHandoff } = {},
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
      handoff={options.handoff ?? new FileHandoff()}
      storage={window.localStorage}
    />,
  );
  return { favorites, history };
}

function sidebar(): HTMLElement {
  return screen.getByRole('complementary', { name: 'Barre latérale' });
}

function trail(): HTMLElement {
  return screen.getByRole('navigation', { name: 'Fil d’Ariane' });
}

describe('App', () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset['theme'];
    window.history.replaceState(null, '', '/');
  });

  it('asks what to do with a file, as the page heading', () => {
    renderApp();

    expect(
      screen.getByRole('heading', { level: 1, name: 'Qu’est-ce qu’on fait de ce fichier ?' }),
    ).toBeInTheDocument();
  });

  it('has a sidebar, a top bar and a main landmark', () => {
    renderApp();

    expect(sidebar()).toBeInTheDocument();
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(
      within(screen.getByRole('banner')).getByText('Tout reste sur cet appareil'),
    ).toBeVisible();
  });

  it('links the logo to the home page', () => {
    renderApp();

    expect(screen.getByRole('link', { name: 'zap, accueil' })).toHaveAttribute('href', '/');
  });

  it('opens a tool page from its address and names the browser tab after it', async () => {
    renderApp();

    act(() => {
      navigate('/test/outil');
    });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Outil de test' }),
    ).toBeInTheDocument();
    expect(document.title).toBe('Outil de test – zap');
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('dates a favourite tool from its last visit', async () => {
    const favorites = new FavoritesStore(window.localStorage);
    favorites.add('fake', new Date('2020-01-01T09:00:00'));
    renderApp({ favorites });

    act(() => {
      navigate('/test/outil');
    });
    await screen.findByRole('heading', { level: 1, name: 'Outil de test' });

    expect(favorites.list()[0]?.date.getFullYear()).toBeGreaterThan(2020);
  });

  it('remembers the tools opened, for Récents (D-036)', async () => {
    const { history } = renderApp();

    act(() => {
      navigate('/test/outil');
    });
    await screen.findByRole('heading', { level: 1, name: 'Outil de test' });

    expect(history.tools.list().map((recent) => recent.tool)).toEqual(['fake']);
  });

  it('says when an address leads nowhere', () => {
    window.history.replaceState(null, '', '/nulle-part');

    renderApp();

    expect(screen.getByRole('heading', { level: 1, name: 'Page introuvable' })).toBeInTheDocument();
  });

  it('opens the page of a family from its card on the home page', async () => {
    const user = userEvent.setup();
    renderApp();
    const families = screen.getByRole('region', { name: 'Les 3 outils, par famille' });

    await user.click(within(families).getByRole('link', { name: /PDF/ }));

    expect(window.location.pathname).toBe('/pdf');
    expect(screen.getByRole('heading', { level: 1, name: 'PDF' })).toBeInTheDocument();
    expect(within(screen.getByRole('main')).getByText('Signer un PDF')).toBeInTheDocument();
    expect(document.title).toBe('PDF – zap');
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('shows where the page is in the top bar, with a way back home', () => {
    window.history.replaceState(null, '', '/pdf');

    renderApp();

    expect(within(trail()).getByRole('link', { name: 'Accueil' })).toHaveAttribute('href', '/');
    expect(within(trail()).getByText('PDF')).toHaveAttribute('aria-current', 'page');
  });

  it('unfolds the family of the page shown in the sidebar, and folds it on demand', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/pdf');
    renderApp();
    const fold = within(sidebar()).getByRole('button', { name: 'Replier PDF' });

    expect(fold).toHaveAttribute('aria-expanded', 'true');
    expect(within(sidebar()).getByRole('link', { name: 'Outil de test' })).toHaveAttribute(
      'href',
      '/test/outil',
    );

    await user.click(fold);

    expect(within(sidebar()).getByRole('button', { name: 'Déplier PDF' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(
      within(sidebar()).queryByRole('link', { name: 'Outil de test' }),
    ).not.toBeInTheDocument();
  });

  it('folds the sidebar and remembers it in this browser', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole('button', { name: 'Replier la barre latérale' }));

    expect(window.localStorage.getItem('zap.sidebar')).toBe('"folded"');

    await user.click(screen.getByRole('button', { name: 'Afficher la barre latérale' }));

    expect(window.localStorage.getItem('zap.sidebar')).toBe('"open"');
  });

  it('adds a tool to the favourites from its tile, and lists it on the home page', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/pdf');
    const { favorites } = renderApp();

    await user.click(screen.getByRole('button', { name: 'Ajouter Outil de test aux favoris' }));
    await user.click(within(trail()).getByRole('link', { name: 'Accueil' }));

    expect(favorites.has('fake')).toBe(true);
    const panel = screen.getByRole('region', { name: 'Tes favoris' });
    expect(within(panel).getByRole('link', { name: /Outil de test/ })).toBeInTheDocument();
  });

  it('lists the keyboard shortcuts from the sidebar', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(within(sidebar()).getByRole('link', { name: 'Raccourcis' }));

    expect(
      screen.getByRole('heading', { level: 1, name: 'Raccourcis clavier' }),
    ).toBeInTheDocument();
    expect(document.title).toBe('Raccourcis clavier – zap');
  });

  it('opens the settings, the recent files and the favourites from the sidebar', async () => {
    const user = userEvent.setup();
    renderApp();

    for (const [link, heading] of [
      ['Paramètres', 'Paramètres'],
      ['Récents', 'Récents'],
      ['Favoris', 'Tes favoris'],
    ] as const) {
      await user.click(within(sidebar()).getByRole('link', { name: link }));

      expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
      expect(within(sidebar()).getByRole('link', { name: link })).toHaveAttribute(
        'aria-current',
        'page',
      );
    }
  });

  it('erases everything kept in this browser from the settings', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/parametres');
    const favorites = new FavoritesStore(window.localStorage);
    favorites.add('fake', new Date());
    const history = new LocalHistory(window.localStorage);
    history.filesOpened(['a.pdf'], 'fake', new Date());
    renderApp({ favorites, history });
    await user.click(screen.getByRole('button', { name: 'Passer en mode sombre' }));

    await user.click(screen.getByRole('button', { name: 'Tout effacer' }));
    await user.click(screen.getByRole('button', { name: 'Oui, tout effacer' }));

    expect(favorites.list()).toEqual([]);
    expect(history.files.list()).toEqual([]);
    expect(window.localStorage.getItem('zap.theme')).toBeNull();
    expect(screen.getByRole('button', { name: 'Passer en mode sombre' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Tout est effacé.');
  });

  it('searches every tool in a palette opened from the sidebar', async () => {
    const user = userEvent.setup();
    renderApp();
    const trigger = within(sidebar()).getByRole('button', { name: /Chercher un outil/ });

    await user.click(trigger);
    await user.type(screen.getByRole('combobox', { name: 'Chercher un outil' }), 'sign');

    expect(screen.getByRole('dialog', { name: 'Chercher un outil' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Signer un PDF/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Tamponner/ })).not.toBeInTheDocument();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('starts the search with the key typed on the search field', async () => {
    const user = userEvent.setup();
    renderApp();
    within(sidebar())
      .getByRole('button', { name: /Chercher un outil/ })
      .focus();

    await user.keyboard('t');

    expect(screen.getByRole('combobox', { name: 'Chercher un outil' })).toHaveValue('t');
  });

  it('opens a tool from the palette and leaves the page where it was', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/nulle-part');
    renderApp();

    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    await user.type(screen.getByRole('combobox', { name: 'Chercher un outil' }), 'test{Enter}');

    expect(window.location.pathname).toBe('/test/outil');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Outil de test' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('opens the search palette with Ctrl K, once', () => {
    renderApp();

    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    fireEvent.keyDown(document, { key: 'K', metaKey: true });

    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('combobox', { name: 'Chercher un outil' })).toHaveFocus();
  });

  it('switches to the dark theme and remembers it', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole('button', { name: 'Passer en mode sombre' }));

    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(screen.getByRole('button', { name: 'Passer en mode clair' })).toBeInTheDocument();
    expect(window.localStorage.getItem('zap.theme')).toBe('dark');
  });

  it('hands dropped PDF files to the PDF organiser, and remembers their names', async () => {
    const user = userEvent.setup();
    const handoff = new FileHandoff();
    const { history } = renderApp({ handoff });
    const pdf = new File(['%PDF'], 'a.pdf', { type: 'application/pdf' });

    await user.upload(screen.getByTestId('hero-file-input'), pdf);

    expect(window.location.pathname).toBe('/pdf/organiser');
    expect(handoff.take()).toEqual([pdf]);
    expect(history.files.list().map((file) => file.name)).toEqual(['a.pdf']);
  });

  it('says plainly when no tool opens the file yet', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const { history } = renderApp();

    await user.upload(
      screen.getByTestId('hero-file-input'),
      new File(['x'], 'photo.jpg', { type: 'image/jpeg' }),
    );

    expect(screen.getByRole('status')).toHaveTextContent(
      'Pour l’instant, seuls les PDF s’ouvrent depuis ici.',
    );
    expect(window.location.pathname).toBe('/');
    expect(history.files.list()).toEqual([]);
  });
});
