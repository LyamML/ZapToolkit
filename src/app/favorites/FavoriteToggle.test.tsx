import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { FavoritesContext } from './favoritesContext';
import { FavoritesStore } from './FavoritesStore';
import { FavoriteToggle } from './FavoriteToggle';

function renderToggle(variant: 'page' | 'tile', store: FavoritesStore | null): void {
  render(
    <FavoritesContext value={store}>
      <FavoriteToggle toolId="qr-codes" toolName="QR codes" variant={variant} />
    </FavoritesContext>,
  );
}

describe('FavoriteToggle', () => {
  let store: FavoritesStore;

  beforeEach(() => {
    window.localStorage.clear();
    store = new FavoritesStore(window.localStorage);
  });

  it('adds the tool to the favourites, then removes it', async () => {
    const user = userEvent.setup();
    renderToggle('page', store);
    const button = screen.getByRole('button', { name: 'Ajouter aux favoris' });
    expect(button).toHaveAttribute('aria-pressed', 'false');

    await user.click(button);

    expect(store.has('qr-codes')).toBe(true);
    expect(screen.getByRole('button', { name: 'Retirer des favoris' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(screen.getByRole('button', { name: 'Retirer des favoris' }));
    expect(store.has('qr-codes')).toBe(false);
  });

  it('names the tool on a tile, where several stars sit side by side', async () => {
    const user = userEvent.setup();
    renderToggle('tile', store);

    await user.click(screen.getByRole('button', { name: 'Ajouter QR codes aux favoris' }));

    expect(
      screen.getByRole('button', { name: 'Retirer QR codes des favoris' }),
    ).toBeInTheDocument();
  });

  it('shows the state of a tool that is already a favourite', () => {
    store.add('qr-codes', new Date());
    renderToggle('tile', store);

    expect(screen.getByRole('button', { name: 'Retirer QR codes des favoris' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('renders nothing outside the app', () => {
    renderToggle('page', null);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
