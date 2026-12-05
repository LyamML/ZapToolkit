import { render, screen } from '@testing-library/react';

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
    expect(screen.getByText('4 tools')).toBeInTheDocument();
  });

  it('shows every tool of the family, those the home page hides included', () => {
    renderPage();

    for (const name of ['Organize PDF', 'Stamp a PDF', 'Sign a PDF', 'PDF to text']) {
      expect(screen.getByText(name)).toBeInTheDocument();
    }
    expect(screen.queryByText(/See the/)).not.toBeInTheDocument();
  });

  it('links the built tools, with their star, and marks the others as coming soon', () => {
    renderPage();

    expect(screen.getByRole('link', { name: 'Organize PDF' })).toHaveAttribute(
      'href',
      '/pdf/organize',
    );
    expect(
      screen.getByRole('button', { name: 'Add Organize PDF to favorites' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('coming soon')).toHaveLength(3);
  });
});
