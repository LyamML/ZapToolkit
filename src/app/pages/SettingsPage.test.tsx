import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { FavoritesStore } from '../favorites/FavoritesStore';
import type { Locale } from '../i18n/Locale';
import { LocaleContext } from '../i18n/LocaleContext';
import { LocalHistory } from '../local/LocalHistory';
import { SettingsPage } from './SettingsPage';

function renderSettings(
  onErase: () => void = () => undefined,
  locale: Locale = 'en',
): {
  history: LocalHistory;
  favorites: FavoritesStore;
} {
  const history = new LocalHistory(window.localStorage);
  const favorites = new FavoritesStore(window.localStorage);
  render(
    <LocaleContext value={locale}>
      <SettingsPage history={history} favorites={favorites} onErase={onErase} />
    </LocaleContext>,
  );
  return { history, favorites };
}

function stored(name: string): string | null | undefined {
  const row = screen.getByText(name, { selector: 'dt' }).parentElement;
  return row?.querySelector('dd')?.textContent;
}

describe('SettingsPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('keeps the recent files and tools by default, not the copies (D-036)', () => {
    renderSettings();

    expect(screen.getByRole('switch', { name: 'Recent files' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Recently used tools' })).toBeChecked();
    const copies = screen.getByRole('switch', { name: 'Keep a copy of recent files' });
    expect(copies).not.toBeChecked();
    expect(copies).toBeDisabled();
  });

  it('says what each switch does', () => {
    renderSettings();

    expect(screen.getByRole('switch', { name: 'Recent files' })).toHaveAccessibleDescription(
      'Keep the names of the last files opened, to find them on the home page.',
    );
  });

  it('turns a history off, which forgets what it kept', async () => {
    const user = userEvent.setup();
    const { history } = renderSettings();
    act(() => {
      history.filesOpened(['a.pdf'], 'pdf-organizer', new Date());
    });

    await user.click(screen.getByRole('switch', { name: 'Recent files' }));

    expect(screen.getByRole('switch', { name: 'Recent files' })).not.toBeChecked();
    expect(history.settings().recentFiles).toBe(false);
    expect(history.files.list()).toEqual([]);
    expect(stored('Recent files')).toBe('0 names');
  });

  it('counts what this browser keeps', () => {
    const { history, favorites } = renderSettings();

    expect(stored('Favorites')).toBe('0 tools');

    act(() => {
      favorites.add('qr-codes', new Date());
      favorites.add('passwords', new Date());
      history.toolOpened('jwt', new Date());
    });

    expect(stored('Favorites')).toBe('2 tools');
    expect(stored('Recent tools')).toBe('1 tool');
    expect(stored('File copies')).toBe('none');
    expect(stored('Preferences')).toMatch(/^language, theme/);
  });

  it('asks before erasing everything, and says when it is done', async () => {
    const user = userEvent.setup();
    const onErase = vi.fn();
    renderSettings(onErase);

    await user.click(screen.getByRole('button', { name: 'Erase everything' }));

    expect(onErase).not.toHaveBeenCalled();
    const confirm = screen.getByRole('group', { name: 'Confirm erasing' });
    await user.click(within(confirm).getByRole('button', { name: 'Yes, erase everything' }));

    expect(onErase).toHaveBeenCalledOnce();
    expect(screen.getByRole('status')).toHaveTextContent('Everything is erased.');
    expect(screen.getByRole('button', { name: 'Erase everything' })).toBeInTheDocument();
  });

  it('erases nothing when the user cancels', async () => {
    const user = userEvent.setup();
    const onErase = vi.fn();
    renderSettings(onErase);

    await user.click(screen.getByRole('button', { name: 'Erase everything' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(onErase).not.toHaveBeenCalled();
    expect(screen.queryByRole('group', { name: 'Confirm erasing' })).not.toBeInTheDocument();
  });

  it('speaks French, with French plurals, when the page is in French', () => {
    renderSettings(undefined, 'fr');

    expect(screen.getByRole('heading', { level: 1, name: 'Paramètres' })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Fichiers récents' })).toBeChecked();
    expect(stored('Favoris')).toBe('0 outil');
    expect(stored('Copies de fichiers')).toBe('aucune');
    expect(screen.getByRole('button', { name: 'Tout effacer' })).toBeInTheDocument();
  });

  it('gives, for phones, the links the sidebar holds on a computer (D-049)', () => {
    renderSettings();

    const more = screen.getByRole('region', { name: 'More' });
    expect(more).toHaveClass('settings-more');
    const links = within(more).getAllByRole('link');
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Favorites', '/favorites'],
      ['Suggest a tool', 'https://github.com/LyamML/ZapToolkit/issues'],
      ['About', '/#about'],
      ['Shortcuts', '/keyboard-shortcuts'],
      ['Source code', 'https://github.com/LyamML/ZapToolkit'],
    ]);
    expect(within(more).getByText(/^v\d/)).toBeInTheDocument();
  });

  it('names those links in French too', () => {
    renderSettings(undefined, 'fr');

    const more = screen.getByRole('region', { name: 'Plus' });
    expect(
      within(more)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Favoris', 'Proposer un outil', 'À propos', 'Raccourcis', 'Code source']);
  });
});
