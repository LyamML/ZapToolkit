import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { FavoritesContext } from './favoritesContext';
import { FavoritesStore } from './FavoritesStore';
import { FavoriteToggle } from './FavoriteToggle';

function renderToggle(variant: 'band' | 'tile', store: FavoritesStore | null): void {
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
    renderToggle('band', store);
    const button = screen.getByRole('button', { name: 'Add to favorites' });
    expect(button).toHaveAttribute('aria-pressed', 'false');

    await user.click(button);

    expect(store.has('qr-codes')).toBe(true);
    expect(screen.getByRole('button', { name: 'In your favorites' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(screen.getByRole('button', { name: 'In your favorites' }));
    expect(store.has('qr-codes')).toBe(false);
  });

  it('names the tool on a tile, where several stars sit side by side', async () => {
    const user = userEvent.setup();
    renderToggle('tile', store);

    await user.click(screen.getByRole('button', { name: 'Add QR codes to favorites' }));

    expect(
      screen.getByRole('button', { name: 'Remove QR codes from favorites' }),
    ).toBeInTheDocument();
  });

  it('shows the state of a tool that is already a favourite', () => {
    store.add('qr-codes', new Date());
    renderToggle('tile', store);

    expect(screen.getByRole('button', { name: 'Remove QR codes from favorites' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('renders nothing outside the app', () => {
    renderToggle('band', null);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
