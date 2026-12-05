import { createEvent, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { catalog as siteCatalog } from '../catalog/catalogData';
import { FavoritesContext } from '../favorites/favoritesContext';
import { FavoritesStore } from '../favorites/FavoritesStore';
import { LocalHistory } from '../local/LocalHistory';
import { HomePage } from './HomePage';

const DROP_ZONE = { name: /Dépose n’importe quel fichier/ };
const YESTERDAY = (): Date => new Date(Date.now() - 24 * 60 * 60 * 1000);

function renderHome(
  options: {
    favorites?: FavoritesStore;
    history?: LocalHistory;
    onFiles?: (files: File[]) => string | undefined;
  } = {},
): void {
  const favorites = options.favorites ?? new FavoritesStore(window.localStorage);
  render(
    <FavoritesContext value={favorites}>
      <HomePage
        catalog={siteCatalog}
        favorites={favorites}
        history={options.history ?? new LocalHistory(window.localStorage)}
        onFiles={options.onFiles ?? (() => undefined)}
      />
    </FavoritesContext>,
  );
}

describe('HomePage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('asks what to do with a file, as the page heading', () => {
    renderHome();

    expect(
      screen.getByRole('heading', { level: 1, name: 'Qu’est-ce qu’on fait de ce fichier ?' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voir les 145 outils' })).toHaveAttribute(
      'href',
      '#familles',
    );
  });

  describe('drop zone', () => {
    it('reads as one button that opens the file picker', () => {
      renderHome();

      expect(screen.getByRole('button', DROP_ZONE)).toHaveAccessibleDescription(
        'Zap reconnaît le format et te propose les bons outils.',
      );
    });

    it('takes dropped files', () => {
      const onFiles = vi.fn(() => undefined);
      renderHome({ onFiles });
      const file = new File(['x'], 'a.pdf');

      fireEvent.drop(screen.getByRole('button', DROP_ZONE), {
        dataTransfer: { files: [file], types: ['Files'] },
      });

      expect(onFiles).toHaveBeenCalledWith([file]);
    });

    it('accepts a drag that carries files and shows it', () => {
      renderHome();
      const zone = screen.getByRole('button', DROP_ZONE);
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

      await user.click(screen.getByRole('button', DROP_ZONE));

      expect(click).toHaveBeenCalled();
    });
  });

  describe('how files stay on the device', () => {
    it('lists the tools that protect privacy, each with what it does', () => {
      renderHome();
      const band = screen.getByRole('region', { name: 'Tes fichiers restent sur ton appareil.' });

      expect(within(band).getAllByRole('listitem')).toHaveLength(3 + 8);
      expect(
        within(band).getByText('Masquer e-mails, numéros de téléphone et noms.'),
      ).toBeInTheDocument();
    });
  });

  describe('recent files', () => {
    it('says where they will show up while there is none', () => {
      renderHome();
      const panel = screen.getByRole('region', { name: 'Fichiers récents' });

      expect(
        within(panel).getByText('Les fichiers que tu déposes sur cette page apparaîtront ici.'),
      ).toBeInTheDocument();
      expect(within(panel).queryByRole('link', { name: 'Tout voir →' })).not.toBeInTheDocument();
    });

    it('lists each file with its tool and the day, and leads to all of them', () => {
      const history = new LocalHistory(window.localStorage);
      history.filesOpened(['contrat.pdf'], 'pdf-organizer', YESTERDAY());
      renderHome({ history });
      const panel = screen.getByRole('region', { name: 'Fichiers récents' });

      const link = within(panel).getByRole('link', { name: /contrat\.pdf/ });
      expect(link).toHaveAttribute('href', '/pdf/organiser');
      expect(link).toHaveTextContent('contrat.pdfRéorganiser PDFhier');
      expect(within(panel).getByRole('link', { name: 'Tout voir →' })).toHaveAttribute(
        'href',
        '/recents',
      );
    });

    it('is left out when the setting is off (D-036)', () => {
      const history = new LocalHistory(window.localStorage);
      history.change('recentFiles', false);
      renderHome({ history });

      expect(screen.queryByRole('region', { name: 'Fichiers récents' })).not.toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Tes favoris' })).toBeInTheDocument();
    });
  });

  describe('favourites', () => {
    it('says how to add one while there is none', () => {
      renderHome();
      const panel = screen.getByRole('region', { name: 'Tes favoris' });

      expect(
        within(panel).getByText('Aucun favori pour l’instant. L’étoile d’un outil l’ajoute ici.'),
      ).toBeInTheDocument();
    });

    it('links each favourite to its tool, and leads to all of them', () => {
      const favorites = new FavoritesStore(window.localStorage);
      favorites.add('pdf-organizer', YESTERDAY());
      renderHome({ favorites });
      const panel = screen.getByRole('region', { name: 'Tes favoris' });

      expect(within(panel).getByRole('link', { name: /Réorganiser PDF/ })).toHaveAttribute(
        'href',
        '/pdf/organiser',
      );
      expect(within(panel).getByRole('link', { name: 'Les 1 →' })).toHaveAttribute(
        'href',
        '/favoris',
      );
    });

    it('shows the last five only', () => {
      const favorites = new FavoritesStore(window.localStorage);
      for (const id of ['qr-codes', 'passwords', 'vat', 'json-workshop', 'csv-workshop', 'jwt']) {
        favorites.add(id, new Date());
      }
      renderHome({ favorites });
      const panel = screen.getByRole('region', { name: 'Tes favoris' });

      expect(within(panel).getAllByRole('listitem')).toHaveLength(5);
      expect(within(panel).getByRole('link', { name: 'Les 6 →' })).toBeInTheDocument();
    });

    it('skips favourites of tools the catalogue does not know', () => {
      const favorites = new FavoritesStore(window.localStorage);
      favorites.add('gone', new Date());
      renderHome({ favorites });

      expect(screen.getByText(/^Aucun favori pour l’instant/)).toBeInTheDocument();
    });
  });

  describe('tools', () => {
    it('offers twelve tools in quick access, a link once built', () => {
      renderHome();
      const quick = screen.getByRole('region', { name: 'Accès rapide' });

      expect(within(quick).getAllByRole('listitem')).toHaveLength(12);
      expect(within(quick).getByRole('link', { name: 'Réorganiser PDF' })).toHaveAttribute(
        'href',
        '/pdf/organiser',
      );
    });

    it('shows a tool that is not built yet as coming soon, without a link (D-032)', () => {
      renderHome();
      const quick = screen.getByRole('region', { name: 'Accès rapide' });

      expect(within(quick).getByText('QR codes').parentElement).toHaveTextContent(
        'QR codesbientôt',
      );
      expect(within(quick).queryByRole('link', { name: /QR codes/ })).not.toBeInTheDocument();
    });

    it('ranks the most used tools, leading to the alias people search for', () => {
      renderHome();
      const list = within(screen.getByRole('region', { name: 'Les plus utilisés' })).getByRole(
        'list',
      );

      expect(within(list).getAllByRole('listitem')).toHaveLength(16);
      const merge = within(list).getByRole('link', { name: /Fusionner des PDF/ });
      expect(merge).toHaveAttribute('href', '/pdf/fusionner');
      expect(merge).toHaveTextContent('04Fusionner des PDFPDF · Réorganiser PDF');
    });

    it('leads to the page of every family, with its number of tools', () => {
      renderHome();
      const families = screen.getByRole('region', { name: 'Les 145 outils, par famille' });

      expect(within(families).getAllByRole('link')).toHaveLength(14);
      const pdf = within(families).getByRole('link', { name: /^13\s*PDF$/ });
      expect(pdf).toHaveAttribute('href', '/pdf');
    });

    it('puts a few families forward, each ending with a link to all its tools', () => {
      renderHome();
      const pdf = screen.getByRole('region', { name: 'Outils PDF' });

      expect(within(pdf).getByRole('link', { name: 'Les 13 outils PDF' })).toHaveAttribute(
        'href',
        '/pdf',
      );
      expect(within(pdf).getByRole('link', { name: /^13\s*outils$/ })).toHaveAttribute(
        'href',
        '/pdf',
      );
      expect(screen.getByRole('region', { name: 'Outils images' })).toBeInTheDocument();
    });
  });

  it('says who makes Zap', () => {
    renderHome();
    const author = screen.getByRole('region', { name: 'Fait par LyamML' });

    expect(within(author).getByRole('link', { name: 'En voir plus' })).toHaveAttribute(
      'href',
      'https://lyamml.fr',
    );
  });
});
