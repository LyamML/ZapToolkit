import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { catalog } from '../catalog/catalogData';
import { FavoritesStore } from '../favorites/FavoritesStore';
import { FavoritesPage } from './FavoritesPage';

function renderFavorites(favorites = new FavoritesStore(window.localStorage)): FavoritesStore {
  render(<FavoritesPage catalog={catalog} favorites={favorites} />);
  return favorites;
}

describe('FavoritesPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('says how to add one while there is none, with nothing to edit', () => {
    renderFavorites();

    expect(
      screen.getByText('Aucun favori pour l’instant. L’étoile d’un outil l’ajoute ici.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Modifier' })).not.toBeInTheDocument();
  });

  it('lists each favourite with a link to its tool and the day it was used', () => {
    const favorites = new FavoritesStore(window.localStorage);
    favorites.add('pdf-organizer', new Date(Date.now() - 24 * 60 * 60 * 1000));
    renderFavorites(favorites);

    const link = screen.getByRole('link', { name: /Réorganiser PDF/ });
    expect(link).toHaveAttribute('href', '/pdf/organiser');
    expect(link).toHaveTextContent('hier');
  });

  it('removes a favourite in edit mode', async () => {
    const user = userEvent.setup();
    const favorites = new FavoritesStore(window.localStorage);
    favorites.add('qr-codes', new Date());
    favorites.add('pdf-organizer', new Date());
    renderFavorites(favorites);

    await user.click(screen.getByRole('button', { name: 'Modifier' }));
    await user.click(screen.getByRole('button', { name: 'Retirer QR codes des favoris' }));
    await user.click(screen.getByRole('button', { name: 'Terminé' }));

    expect(favorites.has('qr-codes')).toBe(false);
    expect(screen.queryByText('QR codes')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Modifier' })).toBeInTheDocument();
  });

  it('leaves edit mode once the last favourite is gone', async () => {
    const user = userEvent.setup();
    const favorites = new FavoritesStore(window.localStorage);
    favorites.add('pdf-organizer', new Date());
    renderFavorites(favorites);

    await user.click(screen.getByRole('button', { name: 'Modifier' }));
    await user.click(screen.getByRole('button', { name: 'Retirer Réorganiser PDF des favoris' }));

    expect(screen.queryByRole('button', { name: 'Terminé' })).not.toBeInTheDocument();
    expect(screen.getByText(/^Aucun favori pour l’instant/)).toBeInTheDocument();
  });
});
