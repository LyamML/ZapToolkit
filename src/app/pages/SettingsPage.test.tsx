import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { FavoritesStore } from '../favorites/FavoritesStore';
import { LocalHistory } from '../local/LocalHistory';
import { SettingsPage } from './SettingsPage';

function renderSettings(onErase: () => void = () => undefined): {
  history: LocalHistory;
  favorites: FavoritesStore;
} {
  const history = new LocalHistory(window.localStorage);
  const favorites = new FavoritesStore(window.localStorage);
  render(<SettingsPage history={history} favorites={favorites} onErase={onErase} />);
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

    expect(screen.getByRole('switch', { name: 'Fichiers récents' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Outils récemment utilisés' })).toBeChecked();
    const copies = screen.getByRole('switch', { name: 'Garder une copie des fichiers récents' });
    expect(copies).not.toBeChecked();
    expect(copies).toBeDisabled();
  });

  it('says what each switch does', () => {
    renderSettings();

    expect(screen.getByRole('switch', { name: 'Fichiers récents' })).toHaveAccessibleDescription(
      'Garder le nom des derniers fichiers ouverts, pour les retrouver sur l’accueil.',
    );
  });

  it('turns a history off, which forgets what it kept', async () => {
    const user = userEvent.setup();
    const { history } = renderSettings();
    act(() => {
      history.filesOpened(['a.pdf'], 'pdf-organizer', new Date());
    });

    await user.click(screen.getByRole('switch', { name: 'Fichiers récents' }));

    expect(screen.getByRole('switch', { name: 'Fichiers récents' })).not.toBeChecked();
    expect(history.settings().recentFiles).toBe(false);
    expect(history.files.list()).toEqual([]);
    expect(stored('Fichiers récents')).toBe('0 nom');
  });

  it('counts what this browser keeps', () => {
    const { history, favorites } = renderSettings();

    expect(stored('Favoris')).toBe('0 outil');

    act(() => {
      favorites.add('qr-codes', new Date());
      favorites.add('passwords', new Date());
      history.toolOpened('jwt', new Date());
    });

    expect(stored('Favoris')).toBe('2 outils');
    expect(stored('Outils récents')).toBe('1 outil');
    expect(stored('Copies de fichiers')).toBe('aucune');
  });

  it('asks before erasing everything, and says when it is done', async () => {
    const user = userEvent.setup();
    const onErase = vi.fn();
    renderSettings(onErase);

    await user.click(screen.getByRole('button', { name: 'Tout effacer' }));

    expect(onErase).not.toHaveBeenCalled();
    const confirm = screen.getByRole('group', { name: 'Confirmer l’effacement' });
    await user.click(within(confirm).getByRole('button', { name: 'Oui, tout effacer' }));

    expect(onErase).toHaveBeenCalledOnce();
    expect(screen.getByRole('status')).toHaveTextContent('Tout est effacé.');
    expect(screen.getByRole('button', { name: 'Tout effacer' })).toBeInTheDocument();
  });

  it('erases nothing when the user cancels', async () => {
    const user = userEvent.setup();
    const onErase = vi.fn();
    renderSettings(onErase);

    await user.click(screen.getByRole('button', { name: 'Tout effacer' }));
    await user.click(screen.getByRole('button', { name: 'Annuler' }));

    expect(onErase).not.toHaveBeenCalled();
    expect(screen.queryByRole('group', { name: 'Confirmer l’effacement' })).not.toBeInTheDocument();
  });
});
