import { createEvent, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { catalog as siteCatalog } from '../catalog/catalogData';
import { FavoritesContext } from '../favorites/favoritesContext';
import { FavoritesStore } from '../favorites/FavoritesStore';
import { HomePage } from './HomePage';

function renderHome(
  options: {
    favorites?: FavoritesStore;
    query?: string;
    family?: string;
    onFiles?: (files: File[]) => string | undefined;
  } = {},
): void {
  const favorites = options.favorites ?? new FavoritesStore(window.localStorage);
  render(
    <FavoritesContext value={favorites}>
      <HomePage
        catalog={siteCatalog}
        favorites={favorites}
        query={options.query ?? ''}
        family={options.family ?? null}
        onFiles={options.onFiles ?? (() => undefined)}
      />
    </FavoritesContext>,
  );
}

describe('HomePage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  describe('drop zone', () => {
    it('reads as one button that opens the file picker', () => {
      renderHome();

      expect(screen.getByRole('button', { name: /Dépose un fichier/ })).toBeInTheDocument();
    });

    it('takes dropped files', () => {
      const onFiles = vi.fn(() => undefined);
      renderHome({ onFiles });
      const file = new File(['x'], 'a.pdf');

      fireEvent.drop(screen.getByRole('button', { name: /Dépose un fichier/ }), {
        dataTransfer: { files: [file], types: ['Files'] },
      });

      expect(onFiles).toHaveBeenCalledWith([file]);
    });

    it('accepts a drag that carries files and shows it', () => {
      renderHome();
      const zone = screen.getByRole('button', { name: /Dépose un fichier/ });
      const event = createEvent.dragOver(zone, { dataTransfer: { types: ['Files'] } });

      fireEvent(zone, event);

      expect(event.defaultPrevented).toBe(true);
      expect(zone).toHaveClass('is-dragging');
      fireEvent.dragLeave(zone);
      expect(zone).not.toHaveClass('is-dragging');
    });

    it('takes pasted files', () => {
      const onFiles = vi.fn(() => 'Pas encore.');
      renderHome({ onFiles });
      const file = new File(['x'], 'a.csv');

      fireEvent.paste(document, { clipboardData: { files: [file] } });

      expect(onFiles).toHaveBeenCalledWith([file]);
      expect(screen.getByRole('status')).toHaveTextContent('Pas encore.');
    });

    it('opens the file picker on click', async () => {
      const user = userEvent.setup();
      renderHome();
      const input = screen.getByTestId<HTMLInputElement>('hero-file-input');
      const click = vi.spyOn(input, 'click');

      await user.click(screen.getByRole('button', { name: /Dépose un fichier/ }));

      expect(click).toHaveBeenCalled();
    });
  });

  describe('favourites', () => {
    it('shows a plain empty state when there is none', () => {
      renderHome();
      const panel = screen.getByRole('complementary', { name: 'Tes favoris' });

      expect(within(panel).getByText('Aucun favori pour l’instant.')).toBeInTheDocument();
      expect(within(panel).queryByRole('button', { name: 'Modifier' })).not.toBeInTheDocument();
    });

    it('lists each favourite with a link to its tool and the day it was used', () => {
      const favorites = new FavoritesStore(window.localStorage);
      favorites.add('pdf-organizer', new Date(Date.now() - 24 * 60 * 60 * 1000));
      renderHome({ favorites });
      const panel = screen.getByRole('complementary', { name: 'Tes favoris' });

      const link = within(panel).getByRole('link', { name: /Organiseur PDF/ });
      expect(link).toHaveAttribute('href', '/pdf/organiser');
      expect(link).toHaveTextContent('hier');
      expect(within(panel).getByText('Gardés dans ce navigateur.')).toBeInTheDocument();
    });

    it('skips favourites of tools the catalogue does not know', () => {
      const favorites = new FavoritesStore(window.localStorage);
      favorites.add('gone', new Date());
      renderHome({ favorites });

      expect(screen.getByText('Aucun favori pour l’instant.')).toBeInTheDocument();
    });

    it('removes a favourite in edit mode', async () => {
      const user = userEvent.setup();
      const favorites = new FavoritesStore(window.localStorage);
      favorites.add('qr-codes', new Date());
      favorites.add('pdf-organizer', new Date());
      renderHome({ favorites });

      await user.click(screen.getByRole('button', { name: 'Modifier' }));
      await user.click(screen.getByRole('button', { name: 'Retirer QR codes des favoris' }));
      await user.click(screen.getByRole('button', { name: 'Terminé' }));

      const panel = screen.getByRole('complementary', { name: 'Tes favoris' });
      expect(favorites.has('qr-codes')).toBe(false);
      expect(within(panel).queryByText('QR codes')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Modifier' })).toBeInTheDocument();
    });
  });

  describe('all tools', () => {
    it('offers a shortcut to each family', () => {
      renderHome();
      const families = screen.getByRole('navigation', { name: 'Familles' });

      expect(within(families).getAllByRole('link')).toHaveLength(15);
      expect(within(families).getByRole('link', { name: 'PDF' })).toHaveAttribute(
        'href',
        '/?famille=pdf',
      );
    });

    it('ends each family with a tile to all its tools', () => {
      renderHome();
      const pdf = screen.getByRole('region', { name: 'PDF' });
      const links = within(pdf).getAllByRole('link');

      expect(links.at(-1)).toHaveTextContent('+8Voir les 13 outils PDF →');
      expect(links.at(-1)).toHaveAttribute('href', '/?famille=pdf');
    });

    it('links a built tool, with a star to add it to the favourites', () => {
      renderHome();
      const pdf = screen.getByRole('region', { name: 'PDF' });

      expect(within(pdf).getByRole('link', { name: 'Organiseur PDF' })).toHaveAttribute(
        'href',
        '/pdf/organiser',
      );
      expect(
        within(pdf).getByRole('button', { name: 'Ajouter Organiseur PDF aux favoris' }),
      ).toBeInTheDocument();
    });

    it('shows a tool that is not built yet as coming soon, without a link or a star', () => {
      renderHome();
      const pdf = screen.getByRole('region', { name: 'PDF' });
      const tile = within(pdf).getByText('Tamponner un PDF').closest('.tile');

      expect(tile).toHaveTextContent('Tamponner un PDFbientôt');
      expect(within(pdf).queryByRole('link', { name: /Tamponner/ })).not.toBeInTheDocument();
      expect(within(pdf).queryByRole('button', { name: /Tamponner/ })).not.toBeInTheDocument();
    });

    it('shows every tool of one family when asked', () => {
      renderHome({ family: 'pdf' });

      // The list of all tools, then the one family.
      expect(screen.getAllByRole('region')).toHaveLength(2);
      expect(screen.getByText('Signer un PDF')).toBeInTheDocument();
      expect(screen.queryByText(/Voir les/)).not.toBeInTheDocument();
    });

    it('shows all families when the family asked for is unknown', () => {
      renderHome({ family: 'nope' });

      expect(screen.getAllByRole('region')).toHaveLength(1 + 14);
    });

    it('shows no such tile when the home page already lists them all', () => {
      renderHome();
      const social = screen.getByRole('region', { name: 'Réseaux sociaux' });

      expect(within(social).queryByText(/Voir les/)).not.toBeInTheDocument();
    });

    it('keeps only the matching tools while searching', () => {
      renderHome({ query: 'json' });

      expect(screen.getByText('Atelier JSON')).toBeInTheDocument();
      expect(screen.queryByText(/Voir les/)).not.toBeInTheDocument();
      expect(screen.queryByRole('region', { name: 'PDF' })).not.toBeInTheDocument();
    });

    it('says so when nothing matches', () => {
      renderHome({ query: 'xyz' });

      expect(screen.getByText('Aucun outil ne correspond à « xyz ».')).toBeInTheDocument();
    });
  });
});
