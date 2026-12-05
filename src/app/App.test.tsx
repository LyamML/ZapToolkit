import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { lazy } from 'react';

import { Catalog } from './catalog/Catalog';
import { FavoritesStore } from './favorites/FavoritesStore';
import { FileHandoff } from './handoff/FileHandoff';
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

function renderApp(
  options: { favorites?: FavoritesStore; handoff?: FileHandoff } = {},
): FavoritesStore {
  const favorites = options.favorites ?? new FavoritesStore(window.localStorage);
  render(
    <App
      registry={registry}
      catalog={catalog}
      favorites={favorites}
      theme={new ThemePreference(window.localStorage, { matches: false })}
      handoff={options.handoff ?? new FileHandoff()}
    />,
  );
  return favorites;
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

  it('has a header, a main landmark and a footer', () => {
    renderApp();

    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
  });

  it('links the logo to the home page', () => {
    renderApp();

    expect(screen.getByRole('link', { name: 'zap, accueil' })).toHaveAttribute('href', '/');
  });

  it('links each tile to its tool', () => {
    renderApp();

    expect(screen.getByRole('link', { name: 'Outil de test' })).toHaveAttribute(
      'href',
      '/test/outil',
    );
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

  it('says when an address leads nowhere', () => {
    window.history.replaceState(null, '', '/nulle-part');

    renderApp();

    expect(screen.getByRole('heading', { level: 1, name: 'Page introuvable' })).toBeInTheDocument();
  });

  it('opens the page of a family from its "see all" tile', async () => {
    const user = userEvent.setup();
    renderApp();

    await user.click(screen.getByRole('link', { name: /Voir les 3 outils PDF/ }));

    expect(window.location.pathname).toBe('/pdf');
    expect(screen.getByRole('heading', { level: 1, name: 'PDF' })).toBeInTheDocument();
    expect(screen.getByText('Signer un PDF')).toBeInTheDocument();
    expect(document.title).toBe('PDF – zap');
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('opens the page of a family from its address', () => {
    window.history.replaceState(null, '', '/pdf');

    renderApp();

    expect(screen.getByRole('heading', { level: 1, name: 'PDF' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Accueil' })).toHaveAttribute('href', '/');
  });

  it('adds a tool to the favourites from its tile', async () => {
    const user = userEvent.setup();
    const favorites = renderApp();

    await user.click(screen.getByRole('button', { name: 'Ajouter Outil de test aux favoris' }));

    expect(favorites.has('fake')).toBe(true);
    const panel = screen.getByRole('complementary', { name: 'Tes favoris' });
    expect(within(panel).getByRole('link', { name: /Outil de test/ })).toBeInTheDocument();
  });

  it('credits its author and lists the keyboard shortcuts', async () => {
    const user = userEvent.setup();
    renderApp();
    const footer = screen.getByRole('contentinfo');

    expect(footer).toHaveTextContent(/^Zap, une boîte à outils faite par LyamML(?!\.)/);
    expect(within(footer).getByRole('link', { name: 'LyamML' })).toHaveAttribute(
      'href',
      'https://lyamml.fr',
    );

    await user.click(within(footer).getByRole('link', { name: 'Raccourcis clavier' }));

    expect(
      screen.getByRole('heading', { level: 1, name: 'Raccourcis clavier' }),
    ).toBeInTheDocument();
    expect(document.title).toBe('Raccourcis clavier – zap');
  });

  it('searches every tool in a palette opened from the header', async () => {
    const user = userEvent.setup();
    renderApp();
    const trigger = screen.getByRole('button', { name: 'Chercher un outil ou un format' });

    await user.click(trigger);
    await user.type(screen.getByRole('combobox', { name: 'Chercher un outil' }), 'sign');

    expect(screen.getByRole('dialog', { name: 'Chercher un outil' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Signer un PDF/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Tamponner/ })).not.toBeInTheDocument();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('starts the search with the key typed on the header field', async () => {
    const user = userEvent.setup();
    renderApp();
    screen.getByRole('button', { name: 'Chercher un outil ou un format' }).focus();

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

  it('hands dropped PDF files to the PDF organiser', async () => {
    const user = userEvent.setup();
    const handoff = new FileHandoff();
    renderApp({ handoff });
    const pdf = new File(['%PDF'], 'a.pdf', { type: 'application/pdf' });

    await user.upload(screen.getByTestId('hero-file-input'), pdf);

    expect(window.location.pathname).toBe('/pdf/organiser');
    expect(handoff.take()).toEqual([pdf]);
  });

  it('says plainly when no tool opens the file yet', async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderApp();

    await user.upload(
      screen.getByTestId('hero-file-input'),
      new File(['x'], 'photo.jpg', { type: 'image/jpeg' }),
    );

    expect(screen.getByRole('status')).toHaveTextContent(
      'Pour l’instant, seuls les PDF s’ouvrent depuis ici.',
    );
    expect(window.location.pathname).toBe('/');
  });
});
