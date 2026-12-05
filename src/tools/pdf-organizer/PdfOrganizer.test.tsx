import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';

import { FavoritesContext } from '../../app/favorites/favoritesContext';
import { FavoritesStore } from '../../app/favorites/FavoritesStore';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { PdfError } from '../../engines/pdf/PdfError';
import type { NamedSequence, OpenedSource, PdfGateway } from '../../engines/pdf/PdfGateway';
import { PdfLimits } from '../../engines/pdf/PdfLimits';
import type { PageSequence } from '../../engines/pdf/PageSequence';
import { saveFile } from '../../ui/saveFile';
import { pdfOrganizer } from './definition';
import { PdfOrganizer } from './PdfOrganizer';
import { PdfOrganizerSession } from './PdfOrganizerSession';
import type { ThumbnailRenderer } from './thumbnails';

vi.mock('../../ui/saveFile', () => ({ saveFile: vi.fn() }));

/** Reads the page count from the file content ("pages:3"); anything else is not a PDF. */
class FakeGateway implements PdfGateway {
  private next = 0;
  readonly built: PageSequence[] = [];
  readonly splits: (readonly NamedSequence[])[] = [];

  async open(file: Blob, name: string): Promise<OpenedSource> {
    const match = /^pages:(\d+)$/.exec(await file.text());
    if (match === null) {
      throw new PdfError('not-a-pdf', 'fake', { fileName: name });
    }
    this.next += 1;
    return { sourceId: `s${String(this.next)}`, pageCount: Number(match[1]) };
  }

  build(sequence: PageSequence): Promise<Uint8Array> {
    this.built.push(sequence);
    return Promise.resolve(new Uint8Array([1]));
  }

  split(parts: readonly NamedSequence[]): Promise<Uint8Array> {
    this.splits.push(parts);
    return Promise.resolve(new Uint8Array([2]));
  }

  forget(): void {
    // nothing kept
  }
}

const forgetThumbnails = vi.fn();
const thumbnails: ThumbnailRenderer = {
  render: () => Promise.resolve(),
  forget: forgetThumbnails,
};

function aliasFor(preset: string): ToolAlias {
  const alias = pdfOrganizer.aliases.find((candidate) => candidate.preset === preset);
  if (alias === undefined) {
    throw new Error(`No alias for ${preset}`);
  }
  return alias;
}

function pdf(name: string, pages: number): File {
  return new File([`pages:${String(pages)}`], name, { type: 'application/pdf' });
}

function setup(
  preset = 'organize',
  loadExample = vi.fn(() => Promise.resolve(pdf('exemple.pdf', 6))),
) {
  const gateway = new FakeGateway();
  const session = new PdfOrganizerSession(gateway);
  render(
    <PdfOrganizer
      alias={aliasFor(preset)}
      session={session}
      thumbnails={thumbnails}
      limits={PdfLimits.standard()}
      loadExample={loadExample}
    />,
  );
  return { gateway, session, loadExample, user: userEvent.setup() };
}

async function drop(user: ReturnType<typeof userEvent.setup>, ...files: File[]): Promise<void> {
  await user.upload(screen.getByLabelText(/Dépose tes PDF ici|Ajouter des PDF/), files);
}

/** The pages of the new PDF: one toggle button per page. */
function pages(): HTMLElement[] {
  return screen.queryAllByRole('button', { name: /^Page \d+ :/ });
}

function indexes(session: PdfOrganizerSession): number[] {
  return session.getState().sequence.pages.map((page) => page.pageIndex);
}

async function openOptions(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  const button = screen.getByRole('button', { name: 'Plus d’options' });
  if (button.getAttribute('aria-expanded') !== 'true') {
    await user.click(button);
  }
}

describe('PdfOrganizer', () => {
  beforeEach(() => {
    vi.mocked(saveFile).mockClear();
    window.history.pushState(null, '', '/');
  });

  describe('empty screen', () => {
    it('shows the band without tabs, a large drop zone and the example (D-038, D-039)', () => {
      setup('merge');

      expect(
        screen.getByRole('heading', { level: 1, name: 'Réorganiser PDF' }),
      ).toBeInTheDocument();
      expect(screen.getByText(aliasFor('merge').description)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'PDF' })).toHaveAttribute('href', '/pdf');
      expect(
        screen.queryByRole('navigation', { name: 'Variantes de l’outil' }),
      ).not.toBeInTheDocument();
      expect(screen.getByLabelText(/Dépose tes PDF ici/)).toHaveAttribute('type', 'file');
      expect(screen.getByRole('heading', { name: 'Comment ça marche' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Enregistrer/ })).not.toBeInTheDocument();
    });

    it('offers a star on the band to add the organiser to the favourites', async () => {
      window.localStorage.clear();
      const favorites = new FavoritesStore(window.localStorage);
      render(
        <FavoritesContext value={favorites}>
          <PdfOrganizer
            alias={aliasFor('merge')}
            session={new PdfOrganizerSession(new FakeGateway())}
            thumbnails={thumbnails}
            limits={PdfLimits.standard()}
            loadExample={() => Promise.resolve(pdf('exemple.pdf', 1))}
          />
        </FavoritesContext>,
      );

      await userEvent.click(screen.getByRole('button', { name: 'Ajouter aux favoris' }));

      expect(favorites.has(pdfOrganizer.id)).toBe(true);
      expect(screen.getByRole('button', { name: 'Dans tes favoris' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });

    it('loads the example, and clears everything on demand (A6)', async () => {
      const { user, loadExample } = setup();

      await user.click(
        screen.getAllByRole('button', { name: 'Essayer avec un exemple' })[0] as HTMLElement,
      );
      expect(loadExample).toHaveBeenCalled();
      expect(await screen.findAllByRole('button', { name: /^Page \d+ :/ })).toHaveLength(6);

      await openOptions(user);
      await user.click(screen.getByRole('button', { name: 'Vider le nouveau PDF' }));
      expect(pages()).toHaveLength(0);
      expect(screen.getByRole('list', { name: 'Pages de exemple.pdf' })).toBeInTheDocument();
      expect(screen.queryByLabelText(/Dépose tes PDF ici/)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Vider le nouveau PDF' })).toBeDisabled();
    });

    it('says so when the example cannot be loaded', async () => {
      const { user } = setup(
        'organize',
        vi.fn(() => Promise.reject(new Error('offline'))),
      );

      await user.click(
        screen.getAllByRole('button', { name: 'Essayer avec un exemple' })[0] as HTMLElement,
      );

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'L’exemple n’a pas pu être chargé.',
      );
    });
  });

  describe('files', () => {
    it('lists the dropped files and the pages of the new PDF, and says so', async () => {
      const { user } = setup();

      await drop(user, pdf('a.pdf', 2), pdf('b.pdf', 1));

      expect(await screen.findByText('2 fichiers ajoutés.')).toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'a.pdf' })).toHaveTextContent('2 pages');
      expect(pages()).toHaveLength(3);
      expect(screen.getByRole('button', { name: 'Page 3 : page 1 de b.pdf' })).toBeInTheDocument();
      expect(screen.getByText('3 pages, environ 1 Ko')).toBeInTheDocument();
    });

    it('opens at once the files dropped on the home page, only once', async () => {
      const session = new PdfOrganizerSession(new FakeGateway());
      const ui = (
        <PdfOrganizer
          alias={aliasFor('organize')}
          session={session}
          thumbnails={thumbnails}
          limits={PdfLimits.standard()}
          loadExample={() => Promise.resolve(pdf('exemple.pdf', 1))}
          initialFiles={[pdf('a.pdf', 2)]}
        />
      );
      const { rerender } = render(<StrictMode>{ui}</StrictMode>);

      expect(await screen.findByText('1 fichier ajouté.')).toBeInTheDocument();
      rerender(<StrictMode>{ui}</StrictMode>);
      expect(pages()).toHaveLength(2);
    });

    it('takes PDF pasted with Ctrl+V', async () => {
      setup();

      fireEvent.paste(document, { clipboardData: { files: [pdf('a.pdf', 2)] } });

      expect(await screen.findByText('1 fichier ajouté.')).toBeInTheDocument();
    });

    it('explains why a file was refused and keeps the others (E1)', async () => {
      const { user } = setup();

      await drop(user, new File(['hello'], 'photo.pdf'), pdf('a.pdf', 1));

      expect(await screen.findByRole('alert')).toHaveTextContent('photo.pdf');
      expect(screen.getByRole('alert')).toHaveTextContent('n’est pas un PDF.');
      expect(pages()).toHaveLength(1);
    });

    it('fades the pages of a file left out of the new PDF', async () => {
      const { user } = setup();
      await drop(user, pdf('a.pdf', 2));

      await user.click(await screen.findByRole('button', { name: 'Retirer la page 2' }));

      const list = within(screen.getByRole('list', { name: 'Pages de a.pdf' }));
      expect(list.getAllByRole('listitem')[1]).toHaveClass('is-unused');
      expect(list.getByText('(pas dans le nouveau PDF)')).toBeInTheDocument();
    });

    it('adds every page of a file again, or the pages typed (A7, E7)', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 3));

      await user.click(await screen.findByRole('button', { name: 'Tout ajouter' }));
      expect(indexes(session)).toEqual([0, 1, 2, 0, 1, 2]);

      await user.click(screen.getByRole('button', { name: 'Choisir des pages' }));
      const field = screen.getByLabelText('Pages à ajouter');
      expect(field).toHaveFocus();
      await user.type(field, '9{Enter}');
      expect(field).toHaveAccessibleDescription(/le document n’a que 3 pages/);
      await user.clear(field);
      await user.type(field, '3, 1{Enter}');
      expect(indexes(session)).toEqual([0, 1, 2, 0, 1, 2, 2, 0]);
      expect(screen.queryByLabelText('Pages à ajouter')).not.toBeInTheDocument();
    });

    it('adds a page of a file at the end when it is clicked (A7)', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 3));
      const list = within(await screen.findByRole('list', { name: 'Pages de a.pdf' }));

      await user.click(list.getByRole('button', { name: 'Ajouter la page 2 de a.pdf' }));
      await user.click(list.getByRole('button', { name: 'Ajouter la page 2 de a.pdf' }));

      expect(indexes(session)).toEqual([0, 1, 2, 1, 1]);
      expect(screen.getByRole('status')).toHaveTextContent('Page 2 ajoutée à la fin.');
    });

    it('inserts a page of a file where it is dropped in the new PDF', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 3));
      await user.click(await screen.findByRole('button', { name: 'Retirer la page 3' }));
      const sourcePage = within(screen.getByRole('list', { name: 'Pages de a.pdf' })).getAllByRole(
        'listitem',
      )[2] as HTMLElement;
      const target = pages()[0]?.closest('li') as HTMLElement;

      fireEvent.dragStart(sourcePage, { dataTransfer: { effectAllowed: '' } });
      fireEvent.dragOver(target);
      expect(screen.getByText('Glisse une page ici pour l’insérer')).toBeInTheDocument();
      fireEvent.drop(target);

      expect(indexes(session)).toEqual([2, 0, 1]);
      expect(screen.queryByText('Glisse une page ici pour l’insérer')).not.toBeInTheDocument();
    });

    it('reorders and removes whole files (A1)', async () => {
      const { user, session } = setup('merge');
      await drop(user, pdf('a.pdf', 1), pdf('b.pdf', 1));

      await user.click(await screen.findByRole('button', { name: 'Descendre a.pdf' }));
      expect(session.getState().sequence.pages.map((p) => p.sourceId)).toEqual(['s2', 's1']);
      await user.click(screen.getByRole('button', { name: 'Monter a.pdf' }));
      await user.click(screen.getByRole('button', { name: 'Retirer a.pdf' }));

      expect(screen.queryByRole('region', { name: 'a.pdf' })).not.toBeInTheDocument();
      expect(forgetThumbnails).toHaveBeenCalledWith('s1');
    });
  });

  describe('pages of the new PDF', () => {
    it('selects pages with a click, a run with Shift+click, and shows the count', async () => {
      const { user } = setup();
      await drop(user, pdf('a.pdf', 4));
      await screen.findAllByRole('button', { name: /^Page \d+ :/ });

      await user.click(pages()[0] as HTMLElement);
      await user.keyboard('{Shift>}');
      await user.click(pages()[2] as HTMLElement);
      await user.keyboard('{/Shift}');

      expect(pages().map((page) => page.getAttribute('aria-pressed'))).toEqual([
        'true',
        'true',
        'true',
        'false',
      ]);
      expect(screen.getByText('3 pages sélectionnées')).toBeInTheDocument();
    });

    it('rotates, duplicates and removes the selected pages (A8)', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 2));

      await user.click(await screen.findByRole('button', { name: 'Page 1 : page 1 d’origine' }));
      const selected = within(screen.getByRole('group', { name: 'Pages sélectionnées' }));
      await user.click(selected.getByRole('button', { name: 'Pivoter' }));
      expect(
        screen.getByRole('button', { name: 'Page 1 : page 1 d’origine, pivotée de 90°' }),
      ).toHaveAttribute('aria-pressed', 'true');
      await user.click(selected.getByRole('button', { name: 'Dupliquer' }));
      expect(indexes(session)).toEqual([0, 0, 1]);
      await user.click(selected.getByRole('button', { name: 'Retirer' }));

      // The selection stays on the original page: its copy is kept.
      expect(indexes(session)).toEqual([0, 1]);
      expect(screen.queryByRole('group', { name: 'Pages sélectionnées' })).not.toBeInTheDocument();
    });

    it('acts on one page with the buttons on that page', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 3));

      await user.click(await screen.findByRole('button', { name: 'Pivoter la page 2' }));
      await user.click(screen.getByRole('button', { name: 'Dupliquer la page 2' }));
      expect(session.getState().sequence.at(2)?.rotation.degrees).toBe(90);
      await user.click(screen.getByRole('button', { name: 'Retirer la page 1' }));

      expect(indexes(session)).toEqual([1, 1, 2]);
    });

    it('keeps only the selected pages, whatever the entry point (D-039)', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 3));

      await user.click(await screen.findByRole('button', { name: 'Page 2 : page 2 d’origine' }));
      await user.click(screen.getByRole('button', { name: 'Garder seulement' }));

      expect(indexes(session)).toEqual([1]);
    });

    it('moves the selected pages, or the focused one, with Alt and the arrows', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 3));

      const first = await screen.findByRole('button', { name: 'Page 1 : page 1 d’origine' });
      first.focus();
      await user.keyboard('{Alt>}{ArrowRight}{/Alt}');
      expect(indexes(session)).toEqual([1, 0, 2]);
      expect(screen.getByRole('button', { name: 'Page 2 : page 1 d’origine' })).toHaveFocus();

      await user.click(screen.getByRole('button', { name: 'Page 3 : page 3 d’origine' }));
      await user.keyboard('{Alt>}{ArrowLeft}{/Alt}');
      expect(indexes(session)).toEqual([1, 2, 0]);
      await user.keyboard('{ArrowLeft}');
      expect(indexes(session)).toEqual([1, 2, 0]);
    });

    it('moves a page by drag and drop', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 3));
      const items = (await screen.findAllByRole('button', { name: /^Page \d+ :/ })).map(
        (page) => page.closest('li') as HTMLElement,
      );

      fireEvent.dragStart(items[0] as HTMLElement, { dataTransfer: { effectAllowed: '' } });
      fireEvent.dragOver(items[2] as HTMLElement);
      fireEvent.drop(items[2] as HTMLElement);

      expect(indexes(session)).toEqual([1, 0, 2]);
    });

    it('says what to do once every page is removed, and disables saving (E8)', async () => {
      const { user } = setup();
      await drop(user, pdf('a.pdf', 1));

      await user.click(await screen.findByRole('button', { name: 'Retirer la page 1' }));

      expect(screen.getByText(/Aucune page pour l’instant/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Enregistrer le PDF de 0 page' })).toBeDisabled();
    });
  });

  describe('more options', () => {
    it('opens above the bar and closes with Escape', async () => {
      const { user } = setup();
      await drop(user, pdf('a.pdf', 2));
      const button = await screen.findByRole('button', { name: 'Plus d’options' });

      await user.click(button);
      expect(button).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByRole('button', { name: 'Inverser l’ordre' })).toBeVisible();

      await user.keyboard('{Escape}');
      expect(button).toHaveAttribute('aria-expanded', 'false');
      expect(button).toHaveFocus();
    });

    it('closes on a click elsewhere', async () => {
      const { user } = setup();
      await drop(user, pdf('a.pdf', 2));
      await openOptions(user);

      await user.click(screen.getByRole('heading', { name: 'Ton nouveau PDF' }));

      expect(screen.getByRole('button', { name: 'Plus d’options' })).toHaveAttribute(
        'aria-expanded',
        'false',
      );
    });

    it('selects pages by typing ranges above the pages, and explains a wrong range (A3, E7)', async () => {
      const { user } = setup();
      await drop(user, pdf('a.pdf', 5));
      const field = await screen.findByLabelText('Sélectionner par numéros');

      await user.type(field, '9');
      await user.click(screen.getByRole('button', { name: 'Sélectionner' }));
      expect(field).toHaveAttribute('aria-invalid', 'true');
      expect(field).toHaveAccessibleDescription(/le document n’a que 5 pages/);

      await user.clear(field);
      await user.type(field, '2-3{Enter}');
      expect(field).toHaveAttribute('aria-invalid', 'false');
      expect(screen.getByText('2 pages sélectionnées')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Garder seulement' }));
      expect(pages()).toHaveLength(2);
    });

    it('selects all, reverses, keeps odd or even pages and undoes with Ctrl+Z (A5)', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 3));
      await openOptions(user);

      await user.click(screen.getByRole('button', { name: 'Tout sélectionner' }));
      expect(screen.getByText('3 pages sélectionnées')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Tout désélectionner' }));
      await user.click(screen.getByRole('button', { name: 'Inverser l’ordre' }));
      expect(indexes(session)).toEqual([2, 1, 0]);
      await user.click(screen.getByRole('button', { name: 'Garder les pages impaires' }));
      expect(pages()).toHaveLength(2);

      await user.keyboard('{Control>}z{/Control}');
      expect(pages()).toHaveLength(3);
      await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
      expect(pages()).toHaveLength(2);
      await user.click(screen.getByRole('button', { name: 'Annuler' }));
      await user.click(screen.getByRole('button', { name: 'Rétablir' }));
      // A click on the bar closed the menu.
      await openOptions(user);
      await user.click(screen.getByRole('button', { name: 'Garder les pages paires' }));
      expect(pages()).toHaveLength(1);
    });

    it('holds only the less frequent actions (D-039)', async () => {
      const { user } = setup();
      await drop(user, pdf('a.pdf', 3));
      await openOptions(user);

      for (const name of ['Garder la sélection', 'Retirer la sélection']) {
        expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
      }
      expect(screen.queryByLabelText('Sélectionner les pages')).not.toBeInTheDocument();
      expect(screen.queryByRole('radio', { name: 'Page par page' })).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Tout sélectionner' }));
      await user.click(screen.getByRole('button', { name: 'Vider le nouveau PDF' }));
      expect(pages()).toHaveLength(0);
    });
  });

  describe('splitting', () => {
    it('opens the split choices from the bar, and closes them again (D-039)', async () => {
      const { user, gateway } = setup();
      await drop(user, pdf('devis.pdf', 2));
      const toggle = await screen.findByRole('button', { name: 'Découper en plusieurs fichiers' });
      expect(toggle).toHaveAttribute('aria-pressed', 'false');
      expect(screen.queryByRole('radio', { name: 'Page par page' })).not.toBeInTheDocument();

      await user.click(toggle);
      expect(toggle).toHaveAttribute('aria-pressed', 'true');
      await user.click(screen.getByRole('radio', { name: 'Page par page' }));
      await user.click(screen.getByRole('button', { name: 'Enregistrer les parties' }));

      expect(gateway.splits[0]?.map((part) => part.name)).toEqual([
        'devis-partie-01.pdf',
        'devis-partie-02.pdf',
      ]);

      await user.click(toggle);
      expect(screen.queryByRole('radio', { name: 'Page par page' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Enregistrer le PDF de 2 pages' })).toBeEnabled();
    });
  });

  describe('saving', () => {
    it('saves the merged PDF, named after the first file', async () => {
      const { user } = setup('merge');
      await drop(user, pdf('devis.pdf', 2), pdf('b.pdf', 1));

      expect(await screen.findByText('devis-fusionne.pdf')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Enregistrer le PDF de 3 pages' }));

      expect(saveFile).toHaveBeenCalledWith(
        new Uint8Array([1]),
        'devis-fusionne.pdf',
        'application/pdf',
      );
      expect(await screen.findByText(/C’est prêt : devis-fusionne\.pdf/)).toBeInTheDocument();
    });

    it('renames the new PDF; Escape keeps the old name (A9)', async () => {
      const { user } = setup();
      await drop(user, pdf('devis.pdf', 1));

      await user.click(await screen.findByRole('button', { name: 'Renommer' }));
      const field = screen.getByLabelText('Nom du nouveau PDF');
      expect(field).toHaveValue('devis-organise');
      await user.clear(field);
      await user.type(field, 'oublié{Escape}');
      expect(screen.getByText('devis-organise.pdf')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Renommer' }));
      await user.clear(screen.getByLabelText('Nom du nouveau PDF'));
      await user.type(screen.getByLabelText('Nom du nouveau PDF'), 'Contrat complet{Enter}');
      await user.click(screen.getByRole('button', { name: 'Enregistrer le PDF de 1 page' }));

      expect(saveFile).toHaveBeenCalledWith(
        new Uint8Array([1]),
        'Contrat complet.pdf',
        'application/pdf',
      );
    });

    it('opens with the split choices on the "split" address, and splits by ranges (A2)', async () => {
      const { user, gateway } = setup('split');
      await drop(user, pdf('devis.pdf', 4));
      const ranges = await screen.findByLabelText('Plages');
      expect(
        screen.getByRole('button', { name: 'Découper en plusieurs fichiers' }),
      ).toHaveAttribute('aria-pressed', 'true');
      const submit = screen.getByRole('button', { name: 'Enregistrer les parties' });

      await user.type(ranges, '3-1');
      await user.click(submit);
      expect(ranges).toHaveAccessibleDescription(/le début doit précéder la fin/);

      await user.clear(ranges);
      await user.type(ranges, '1-2, 3-4');
      await user.click(submit);
      expect(saveFile).toHaveBeenCalledWith(
        new Uint8Array([2]),
        'devis-decoupe.zip',
        'application/zip',
      );
      expect(gateway.splits[0]?.map((part) => part.name)).toEqual([
        'devis-p1-2.pdf',
        'devis-p3-4.pdf',
      ]);
    });

    it('splits every N pages and page by page', async () => {
      const { user, gateway } = setup('split');
      await drop(user, pdf('devis.pdf', 3));
      const submit = await screen.findByRole('button', { name: 'Enregistrer les parties' });

      await user.click(screen.getByRole('radio', { name: 'Toutes les N pages' }));
      const size = screen.getByLabelText('Pages par partie');
      await user.clear(size);
      await user.type(size, '0');
      await user.click(submit);
      expect(size).toHaveAccessibleDescription(/nombre entier/);

      await user.clear(size);
      await user.type(size, '2');
      await user.click(submit);
      await user.click(screen.getByRole('radio', { name: 'Page par page' }));
      await user.click(submit);
      await user.click(screen.getByRole('radio', { name: 'Par plages, une partie par plage' }));

      expect(gateway.splits.map((parts) => parts.length)).toEqual([2, 3]);
    });

    it('shows a saving failure in plain words (E9)', async () => {
      const { user, gateway } = setup();
      await drop(user, pdf('a.pdf', 1));
      vi.spyOn(gateway, 'build').mockRejectedValue(new PdfError('write-failed', 'x'));

      await user.click(await screen.findByRole('button', { name: 'Enregistrer le PDF de 1 page' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Le PDF n’a pas pu être créé.');
      expect(saveFile).not.toHaveBeenCalled();
    });
  });
});
