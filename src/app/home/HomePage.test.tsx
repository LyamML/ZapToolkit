import { createEvent, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { catalog as siteCatalog } from '../catalog/catalogData';
import { FavoritesContext } from '../favorites/favoritesContext';
import { FavoritesStore } from '../favorites/FavoritesStore';
import { LocalHistory } from '../local/LocalHistory';
import { HomePage } from './HomePage';

const DROP_ZONE = { name: /Drop any file/ };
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
      screen.getByRole('heading', { level: 1, name: 'What shall we do with this file?' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See the 147 tools' })).toHaveAttribute(
      'href',
      '#families',
    );
  });

  describe('drop zone', () => {
    it('reads as one button that opens the file picker', () => {
      renderHome();

      expect(screen.getByRole('button', DROP_ZONE)).toHaveAccessibleDescription(
        'Zap recognizes the format and suggests the right tools.',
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
      const onFiles = vi.fn(() => 'Not yet.');
      renderHome({ onFiles });
      const file = new File(['x'], 'a.csv');

      fireEvent.paste(document, { clipboardData: { files: [file] } });

      expect(onFiles).toHaveBeenCalledWith([file]);
      expect(screen.getByRole('status')).toHaveTextContent('Not yet.');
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
      const band = screen.getByRole('region', { name: 'Your files stay on your device.' });

      expect(within(band).getAllByRole('listitem')).toHaveLength(3 + 8);
      expect(within(band).getByText('Hide emails, phone numbers and names.')).toBeInTheDocument();
    });

    it('comes after the user’s own files, right above the most used tools', () => {
      renderHome();
      const band = screen.getByRole('region', { name: 'Your files stay on your device.' });

      expect(band.nextElementSibling).toBe(screen.getByRole('region', { name: 'Most used' }));
      expect(band.previousElementSibling).toHaveClass('personal');
    });
  });

  describe('recent files', () => {
    it('says where they will show up while there is none', () => {
      renderHome();
      const panel = screen.getByRole('region', { name: 'Recent files' });

      expect(
        within(panel).getByText('The files you drop on this page will show up here.'),
      ).toBeInTheDocument();
      expect(within(panel).queryByRole('link', { name: 'See all →' })).not.toBeInTheDocument();
    });

    it('lists each file with its tool and the day, and leads to all of them', () => {
      const history = new LocalHistory(window.localStorage);
      history.filesOpened(['contract.pdf'], 'pdf-organizer', YESTERDAY());
      renderHome({ history });
      const panel = screen.getByRole('region', { name: 'Recent files' });

      const link = within(panel).getByRole('link', { name: /contract\.pdf/ });
      expect(link).toHaveAttribute('href', '/pdf/organize');
      expect(link).toHaveTextContent('contract.pdfOrganize PDFyesterday');
      expect(within(panel).getByRole('link', { name: 'See all →' })).toHaveAttribute(
        'href',
        '/recent',
      );
    });

    it('is left out when the setting is off (D-036)', () => {
      const history = new LocalHistory(window.localStorage);
      history.change('recentFiles', false);
      renderHome({ history });

      expect(screen.queryByRole('region', { name: 'Recent files' })).not.toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Your favorites' })).toBeInTheDocument();
    });
  });

  describe('favourites', () => {
    it('says how to add one while there is none', () => {
      renderHome();
      const panel = screen.getByRole('region', { name: 'Your favorites' });

      expect(
        within(panel).getByText('No favorites yet. A tool’s star adds it here.'),
      ).toBeInTheDocument();
    });

    it('links each favourite to its tool, and leads to all of them', () => {
      const favorites = new FavoritesStore(window.localStorage);
      favorites.add('pdf-organizer', YESTERDAY());
      renderHome({ favorites });
      const panel = screen.getByRole('region', { name: 'Your favorites' });

      expect(within(panel).getByRole('link', { name: /Organize PDF/ })).toHaveAttribute(
        'href',
        '/pdf/organize',
      );
      expect(within(panel).getByRole('link', { name: 'All 1 →' })).toHaveAttribute(
        'href',
        '/favorites',
      );
    });

    it('shows the last five only', () => {
      const favorites = new FavoritesStore(window.localStorage);
      for (const id of ['qr-codes', 'passwords', 'vat', 'json-workshop', 'csv-workshop', 'jwt']) {
        favorites.add(id, new Date());
      }
      renderHome({ favorites });
      const panel = screen.getByRole('region', { name: 'Your favorites' });

      expect(within(panel).getAllByRole('listitem')).toHaveLength(5);
      expect(within(panel).getByRole('link', { name: 'All 6 →' })).toBeInTheDocument();
    });

    it('skips favourites of tools the catalogue does not know', () => {
      const favorites = new FavoritesStore(window.localStorage);
      favorites.add('gone', new Date());
      renderHome({ favorites });

      expect(screen.getByText(/^No favorites yet/)).toBeInTheDocument();
    });
  });

  describe('tools', () => {
    it('offers twelve tools in quick access, a link once built', () => {
      renderHome();
      const quick = screen.getByRole('region', { name: 'Quick access' });

      expect(within(quick).getAllByRole('listitem')).toHaveLength(12);
      expect(within(quick).getByRole('link', { name: 'Organize PDF' })).toHaveAttribute(
        'href',
        '/pdf/organize',
      );
    });

    it('shows a tool that is not built yet as coming soon, without a link (D-032)', () => {
      renderHome();
      const quick = screen.getByRole('region', { name: 'Quick access' });

      expect(within(quick).getByText('PDF to images').parentElement).toHaveTextContent(
        'PDF to imagescoming soon',
      );
      expect(within(quick).queryByRole('link', { name: /PDF to images/ })).not.toBeInTheDocument();
    });

    it('leads to the CSV workshop, now built', () => {
      renderHome();
      const quick = screen.getByRole('region', { name: 'Quick access' });

      expect(within(quick).getByRole('link', { name: /CSV workshop/ })).toHaveAttribute(
        'href',
        '/data/csv',
      );
    });

    it('leads to the JSON workshop, now built', () => {
      renderHome();
      const quick = screen.getByRole('region', { name: 'Quick access' });

      expect(within(quick).getByRole('link', { name: /JSON workshop/ })).toHaveAttribute(
        'href',
        '/data/json',
      );
    });

    it('leads to the QR codes tool, now built', () => {
      renderHome();
      const quick = screen.getByRole('region', { name: 'Quick access' });

      expect(within(quick).getByRole('link', { name: /QR codes/ })).toHaveAttribute(
        'href',
        '/everyday/qr-code',
      );
    });

    it('ranks the most used tools, leading to the alias people search for', () => {
      renderHome();
      const list = within(screen.getByRole('region', { name: 'Most used' })).getByRole('list');

      expect(within(list).getAllByRole('listitem')).toHaveLength(16);
      const merge = within(list).getByRole('link', { name: /Merge PDF files/ });
      expect(merge).toHaveAttribute('href', '/pdf/merge');
      expect(merge).toHaveTextContent('04Merge PDF filesPDF · Organize PDF');
    });

    it('leads to the page of every family, with its number of tools', () => {
      renderHome();
      const families = screen.getByRole('region', { name: 'The 147 tools, by family' });

      expect(within(families).getAllByRole('link')).toHaveLength(14);
      const pdf = within(families).getByRole('link', { name: /^13\s*PDF$/ });
      expect(pdf).toHaveAttribute('href', '/pdf');
    });

    it('puts a few families forward, each ending with a link to all its tools', () => {
      renderHome();
      const pdf = screen.getByRole('region', { name: 'PDF tools' });

      expect(within(pdf).getByRole('link', { name: 'All 13 PDF tools' })).toHaveAttribute(
        'href',
        '/pdf',
      );
      expect(within(pdf).getByRole('link', { name: /^13\s*tools$/ })).toHaveAttribute(
        'href',
        '/pdf',
      );
      expect(screen.getByRole('region', { name: 'Image tools' })).toBeInTheDocument();
    });
  });

  it('says who makes Zap', () => {
    renderHome();
    const author = screen.getByRole('region', { name: 'Made by LyamML' });

    expect(within(author).getByRole('link', { name: 'See more' })).toHaveAttribute(
      'href',
      'https://lyamml.fr',
    );
  });
});
