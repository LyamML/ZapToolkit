import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Catalog, type CatalogCategory } from '../catalog/Catalog';
import { pdfCategory } from '../catalog/testing';
import { FavoritesContext } from '../favorites/favoritesContext';
import { FavoritesStore } from '../favorites/FavoritesStore';
import type { Locale } from '../i18n/Locale';
import { LocaleContext } from '../i18n/LocaleContext';
import { LocalHistory } from '../local/LocalHistory';
import { CategoryPage } from './CategoryPage';

const text: CatalogCategory = {
  id: 'text',
  path: '/text',
  name: { en: 'Text', fr: 'Texte' },
  title: { en: 'Text tools', fr: 'Outils de texte' },
  summary: { en: 'Count, clean, find.', fr: 'Compter, nettoyer, chercher.' },
  icon: 'type',
  tint: 'coral',
  shownOnHome: 1,
  tools: [
    {
      id: 'lorem',
      name: { en: 'Placeholder text', fr: 'Faux texte' },
      summary: { en: 'Paragraphs to fill a layout.', fr: 'Des paragraphes pour une maquette.' },
      icon: 'type',
      aliases: ['lorem-ipsum'],
    },
  ],
};

const pdf = pdfCategory();
const catalog = new Catalog([pdf, text]);

function renderPage(
  options: { category?: CatalogCategory; history?: LocalHistory; locale?: Locale } = {},
): void {
  render(
    <LocaleContext value={options.locale ?? 'en'}>
      <FavoritesContext value={new FavoritesStore(window.localStorage)}>
        <CategoryPage
          category={options.category ?? pdf}
          catalog={catalog}
          history={options.history ?? new LocalHistory(window.localStorage)}
        />
      </FavoritesContext>
    </LocaleContext>,
  );
}

function section(name: string | RegExp): HTMLElement {
  const heading = screen.getByRole('heading', { name });
  const region = heading.closest('section');
  if (region === null) {
    throw new Error(`No section around ${String(name)}`);
  }
  return region;
}

function cardNames(region: HTMLElement): string[] {
  return within(region)
    .queryAllByRole('listitem')
    .map((item) => item.querySelector('strong')?.textContent ?? '');
}

describe('CategoryPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('opens on a band with the family title and its line, without a tool counter', () => {
    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: 'PDF tools' })).toBeInTheDocument();
    expect(screen.getByText('Combine, split, stamp, convert.')).toBeInTheDocument();
    expect(screen.queryByText(/^\d+ tools?$/)).not.toBeInTheDocument();
  });

  it('features the built tools only, as large links with their sentence and star', () => {
    renderPage();
    const featured = section('Featured');

    // Named by the tool alone, described by its sentence.
    const link = within(featured).getByRole('link', { name: 'Organize PDF' });
    expect(link).toHaveAttribute('href', '/pdf/organize');
    expect(link).toHaveAccessibleDescription('Merge, split, reorder and rotate pages.');
    expect(
      within(featured).getByRole('button', { name: 'Add Organize PDF to favorites' }),
    ).toBeInTheDocument();
    expect(within(featured).getAllByRole('link')).toHaveLength(1);
  });

  it('has no featured section in a family without a built tool', () => {
    renderPage({ category: text });

    expect(screen.queryByRole('heading', { name: 'Featured' })).not.toBeInTheDocument();
  });

  it('lists the built tools under "All", with their sentence, star and link', () => {
    renderPage();
    const all = section('All PDF tools');

    const grid = within(all).getAllByRole('list')[0];
    if (grid === undefined) {
      throw new Error('No grid');
    }
    expect(cardNames(grid)).toEqual(['Organize PDF']);
    const link = within(grid).getByRole('link', { name: 'Organize PDF' });
    expect(link).toHaveAttribute('href', '/pdf/organize');
    expect(link).toHaveAccessibleDescription('Merge, split, reorder and rotate pages.');
    expect(within(grid).getByText('Merge, split, reorder and rotate pages.')).toBeInTheDocument();
    expect(
      within(grid).getByRole('button', { name: 'Add Organize PDF to favorites' }),
    ).toBeInTheDocument();
  });

  it('folds the tools to come in a "Coming soon" section, not links (D-048)', async () => {
    const user = userEvent.setup();
    renderPage();

    const toggle = screen.getByRole('button', { name: 'Coming soon' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Stamp a PDF')).not.toBeInTheDocument();

    await user.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const soon = section('Coming soon');
    expect(cardNames(soon)).toEqual(['Stamp a PDF', 'Sign a PDF', 'PDF to text']);
    expect(within(soon).queryByRole('link')).not.toBeInTheDocument();
    expect(within(soon).queryByRole('button', { name: /favorites/ })).not.toBeInTheDocument();
    expect(within(soon).getByText('Get the text of every page.')).toBeInTheDocument();

    await user.click(toggle);
    expect(screen.queryByText('Stamp a PDF')).not.toBeInTheDocument();
  });

  it('has a labelled filter that says how many tools it searches', () => {
    renderPage();

    expect(screen.getByRole('searchbox', { name: 'Filter tools' })).toHaveAttribute(
      'placeholder',
      'Filter 4 tools',
    );
  });

  it('filters by alias and opens "Coming soon" when a match is there', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByRole('searchbox', { name: 'Filter tools' }), 'bates');

    expect(screen.getByRole('button', { name: 'Coming soon' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    const soon = section('Coming soon');
    expect(cardNames(soon)).toEqual(['Stamp a PDF']);
    // An alias is a slug: it is searched, never shown.
    expect(within(soon).queryByText(/Also:/)).not.toBeInTheDocument();
    expect(cardNames(section('All PDF tools'))).toEqual(['Stamp a PDF']);
    expect(screen.getByRole('status')).toHaveTextContent('1 of 4 tools');
  });

  it('filters by the name in the other language and by the sentence', async () => {
    const user = userEvent.setup();
    renderPage();
    const field = screen.getByRole('searchbox', { name: 'Filter tools' });

    await user.type(field, 'réorganiser');
    const all = section('All PDF tools');
    expect(cardNames(all)).toEqual(['Organize PDF']);
    expect(within(all).getByText(/Also:/)).toHaveTextContent('Also: Réorganiser PDF');
    expect(within(all).getByText('Réorganiser', { selector: 'mark' })).toBeInTheDocument();

    await user.clear(field);
    await user.type(field, 'every page');
    expect(cardNames(section('Coming soon'))).toEqual(['PDF to text']);
  });

  it('opens "Coming soon" when matches appear, not again once the user folded it', async () => {
    const user = userEvent.setup();
    renderPage();
    const field = screen.getByRole('searchbox', { name: 'Filter tools' });
    const toggle = (): HTMLElement => screen.getByRole('button', { name: 'Coming soon' });

    await user.type(field, 'sign');
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
    await user.click(toggle());
    await user.type(field, ' a');
    expect(toggle()).toHaveAttribute('aria-expanded', 'false');

    await user.clear(field);
    await user.type(field, 'zzz');
    await user.clear(field);
    await user.type(field, 'text');
    expect(toggle()).toHaveAttribute('aria-expanded', 'true');
  });

  it('says when nothing matches, and clears the filter with its button', async () => {
    const user = userEvent.setup();
    renderPage();
    const field = screen.getByRole('searchbox', { name: 'Filter tools' });

    await user.type(field, 'spreadsheet');

    expect(screen.getByRole('status')).toHaveTextContent('No tool matches.');
    expect(screen.queryByRole('button', { name: 'Coming soon' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear' }));

    expect(field).toHaveValue('');
    expect(field).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(screen.getByRole('button', { name: 'Coming soon' })).toBeInTheDocument();
  });

  it('sorts with one choice at a time: recommended, A–Z, recent', async () => {
    const user = userEvent.setup();
    const history = new LocalHistory(window.localStorage);
    history.toolOpened('pdf-to-text', new Date(2026, 11, 1));
    history.toolOpened('pdf-sign', new Date(2026, 11, 2));
    renderPage({ history });
    await user.click(screen.getByRole('button', { name: 'Coming soon' }));
    const sort = screen.getByRole('group', { name: 'Sort' });
    const recommended = within(sort).getByRole('button', { name: 'Recommended' });

    expect(recommended).toHaveAttribute('aria-pressed', 'true');
    expect(cardNames(section('Coming soon'))).toEqual(['Stamp a PDF', 'Sign a PDF', 'PDF to text']);

    await user.click(within(sort).getByRole('button', { name: 'A–Z' }));
    expect(recommended).toHaveAttribute('aria-pressed', 'false');
    expect(cardNames(section('Coming soon'))).toEqual(['PDF to text', 'Sign a PDF', 'Stamp a PDF']);

    await user.click(within(sort).getByRole('button', { name: 'Recent' }));
    expect(cardNames(section('Coming soon'))).toEqual(['Sign a PDF', 'PDF to text', 'Stamp a PDF']);
  });

  it('links to the other families at the bottom, and to all of them on the top strip', () => {
    renderPage();

    const others = screen.getByRole('navigation', { name: 'Other categories' });
    expect(
      within(others)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Text']);
    expect(within(others).getByRole('link', { name: 'Text' })).toHaveAttribute('href', '/text');

    const strip = screen.getByRole('navigation', { name: 'Categories' });
    expect(
      within(strip)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['PDF', 'Text']);
    expect(within(strip).getByRole('link', { name: 'PDF' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('speaks French, with French typography', async () => {
    const user = userEvent.setup();
    renderPage({ locale: 'fr' });

    expect(screen.getByRole('heading', { level: 1, name: 'Outils PDF' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'À la une' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Tous les outils PDF' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Filtrer les outils' })).toHaveAttribute(
      'placeholder',
      'Filtrer les 4 outils',
    );

    await user.type(screen.getByRole('searchbox'), 'stamp');

    expect(screen.getByText(/Aussi/).textContent).toBe('Aussi\u00a0: Stamp a PDF');
    expect(screen.getByRole('status')).toHaveTextContent('1 outil sur 4');
  });
});
