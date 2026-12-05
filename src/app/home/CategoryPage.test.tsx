import { render, screen, within } from '@testing-library/react';

import { pdfCategory } from '../catalog/testing';
import { FavoritesContext } from '../favorites/favoritesContext';
import { FavoritesStore } from '../favorites/FavoritesStore';
import { CategoryPage } from './CategoryPage';

function renderPage(): void {
  render(
    <FavoritesContext value={new FavoritesStore(window.localStorage)}>
      <CategoryPage category={pdfCategory()} />
    </FavoritesContext>,
  );
}

describe('CategoryPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('is titled after the family and says how many tools it holds', () => {
    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: 'PDF' })).toBeInTheDocument();
    expect(screen.getByText('4 outils')).toBeInTheDocument();
  });

  it('shows every tool of the family, those the home page hides included', () => {
    renderPage();

    for (const name of ['Réorganiser PDF', 'Tamponner un PDF', 'Signer un PDF', 'PDF en texte']) {
      expect(screen.getByText(name)).toBeInTheDocument();
    }
    expect(screen.queryByText(/Voir les/)).not.toBeInTheDocument();
  });

  it('links the built tools, with their star, and marks the others as coming soon', () => {
    renderPage();

    expect(screen.getByRole('link', { name: 'Réorganiser PDF' })).toHaveAttribute(
      'href',
      '/pdf/organiser',
    );
    expect(
      screen.getByRole('button', { name: 'Ajouter Réorganiser PDF aux favoris' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('bientôt')).toHaveLength(3);
  });

  it('leads back to the home page', () => {
    renderPage();
    const trail = screen.getByRole('navigation', { name: 'Fil d’Ariane' });

    expect(within(trail).getByRole('link', { name: 'Accueil' })).toHaveAttribute('href', '/');
    expect(within(trail).getByText('PDF')).toHaveAttribute('aria-current', 'page');
  });
});
