import { fireEvent, render, screen } from '@testing-library/react';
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
  await user.upload(screen.getByLabelText(/Choisir des fichiers|Ajouter des fichiers/), files);
}

function pageBoxes(): HTMLElement[] {
  return screen.getAllByRole('checkbox', { name: /^Page \d+/ });
}

describe('PdfOrganizer', () => {
  beforeEach(() => {
    vi.mocked(saveFile).mockClear();
  });

  it('starts with the title, the drop zone and a short guide', () => {
    setup('merge');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Fusionner des PDF' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Comment ça marche' })).toBeInTheDocument();
    expect(screen.getAllByText(/Rien ne quitte ton appareil/)).toHaveLength(1);
  });

  it('lists the dropped files and one card per page, and says so', async () => {
    const { user } = setup();

    await drop(user, pdf('a.pdf', 2), pdf('b.pdf', 1));

    expect(await screen.findByText('2 fichiers ajoutés.')).toBeInTheDocument();
    expect(pageBoxes()).toHaveLength(3);
    expect(screen.getByRole('checkbox', { name: 'Page 3 : page 1 de b.pdf' })).toBeInTheDocument();
  });

  it('offers a star next to the title to add the organiser to the favourites', async () => {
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
    expect(pageBoxes()).toHaveLength(2);
  });

  it('explains why a file was refused and keeps the others (E1)', async () => {
    const { user } = setup();

    await drop(user, new File(['hello'], 'photo.pdf'), pdf('a.pdf', 1));

    expect(await screen.findByRole('alert')).toHaveTextContent('photo.pdf');
    expect(screen.getByRole('alert')).toHaveTextContent('n’est pas un PDF.');
    expect(pageBoxes()).toHaveLength(1);
  });

  it('rotates the selected pages and names the rotation for screen readers', async () => {
    const { user } = setup();
    await drop(user, pdf('a.pdf', 2));

    await user.click(await screen.findByRole('checkbox', { name: 'Page 1 : page 1 de a.pdf' }));
    await user.click(screen.getByRole('button', { name: 'Pivoter à droite' }));

    expect(
      screen.getByRole('checkbox', { name: 'Page 1 : page 1 de a.pdf, pivotée de 90°' }),
    ).toBeChecked();
  });

  it('selects a run of pages with Shift+click', async () => {
    const { user } = setup();
    await drop(user, pdf('a.pdf', 4));
    await screen.findAllByRole('checkbox', { name: /^Page/ });

    await user.click(pageBoxes()[0] as HTMLElement);
    await user.keyboard('{Shift>}');
    await user.click(pageBoxes()[2] as HTMLElement);
    await user.keyboard('{/Shift}');

    expect(pageBoxes().map((box) => (box as HTMLInputElement).checked)).toEqual([
      true,
      true,
      true,
      false,
    ]);
    expect(screen.getByText('4 pages, 3 sélectionnées')).toBeInTheDocument();
  });

  it('selects pages by typing ranges, and explains a wrong range next to the field (A3, E7)', async () => {
    const { user } = setup('extract');
    await drop(user, pdf('a.pdf', 5));
    const field = await screen.findByLabelText('Sélectionner les pages');

    await user.type(field, '9');
    await user.click(screen.getByRole('button', { name: 'Sélectionner' }));
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAccessibleDescription(/le document n’a que 5 pages/);

    await user.clear(field);
    await user.type(field, '2-3{Enter}');
    expect(field).toHaveAttribute('aria-invalid', 'false');
    await user.click(screen.getByRole('button', { name: 'Garder la sélection' }));
    expect(pageBoxes()).toHaveLength(2);
  });

  it('moves selected pages, reverses, keeps odd pages and undoes with Ctrl+Z (A5)', async () => {
    const { user, session } = setup();
    await drop(user, pdf('a.pdf', 3));
    await user.click(await screen.findByRole('checkbox', { name: 'Page 1 : page 1 de a.pdf' }));

    await user.click(screen.getByRole('button', { name: 'Déplacer après' }));
    expect(session.getState().sequence.pages.map((p) => p.pageIndex)).toEqual([1, 0, 2]);
    await user.click(screen.getByRole('button', { name: 'Déplacer avant' }));
    await user.click(screen.getByRole('button', { name: 'Inverser l’ordre' }));
    expect(session.getState().sequence.pages.map((p) => p.pageIndex)).toEqual([2, 1, 0]);
    await user.click(screen.getByRole('button', { name: 'Garder les pages impaires' }));
    expect(pageBoxes()).toHaveLength(2);

    await user.keyboard('{Control>}z{/Control}');
    expect(pageBoxes()).toHaveLength(3);
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    expect(pageBoxes()).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Annuler' }));
    await user.click(screen.getByRole('button', { name: 'Rétablir' }));
    await user.click(screen.getByRole('button', { name: 'Garder les pages paires' }));
    expect(pageBoxes()).toHaveLength(1);
  });

  it('moves a page by drag and drop', async () => {
    const { user, session } = setup();
    await drop(user, pdf('a.pdf', 3));
    const cards = (await screen.findAllByRole('listitem')).filter((item) =>
      item.classList.contains('page-card'),
    );

    fireEvent.dragStart(cards[0] as HTMLElement, { dataTransfer: { effectAllowed: '' } });
    fireEvent.dragOver(cards[2] as HTMLElement);
    fireEvent.drop(cards[2] as HTMLElement);

    expect(session.getState().sequence.pages.map((p) => p.pageIndex)).toEqual([1, 2, 0]);
  });

  it('reorders and removes whole files (A1)', async () => {
    const { user, session } = setup('merge');
    await drop(user, pdf('a.pdf', 1), pdf('b.pdf', 1));

    await user.click(await screen.findByRole('button', { name: 'Descendre a.pdf' }));
    expect(session.getState().sequence.pages.map((p) => p.sourceId)).toEqual(['s2', 's1']);
    await user.click(screen.getByRole('button', { name: 'Monter a.pdf' }));
    await user.click(screen.getByRole('button', { name: 'Retirer a.pdf' }));

    expect(screen.queryByText('a.pdf')).not.toBeInTheDocument();
    expect(forgetThumbnails).toHaveBeenCalledWith('s1');
  });

  it('downloads the merged PDF, named after the first file', async () => {
    const { user } = setup('merge');
    await drop(user, pdf('devis.pdf', 2), pdf('b.pdf', 1));

    await user.click(await screen.findByRole('button', { name: 'Télécharger le PDF fusionné' }));

    expect(saveFile).toHaveBeenCalledWith(
      new Uint8Array([1]),
      'devis-fusionne.pdf',
      'application/pdf',
    );
    expect(await screen.findByText(/C’est prêt : devis-fusionne\.pdf/)).toBeInTheDocument();
  });

  it('disables the download once every page is removed, and says why (E8)', async () => {
    const { user } = setup();
    await drop(user, pdf('a.pdf', 1));

    await user.click(await screen.findByRole('button', { name: 'Tout sélectionner' }));
    await user.click(screen.getByRole('button', { name: 'Retirer la sélection' }));

    expect(screen.getByRole('button', { name: 'Télécharger le PDF' })).toBeDisabled();
    expect(screen.getByText('Ajoute au moins une page pour télécharger.')).toBeInTheDocument();
  });

  it('splits by ranges, and shows a wrong range next to its field (A2)', async () => {
    const { user, gateway } = setup('split');
    await drop(user, pdf('devis.pdf', 4));
    const ranges = await screen.findByLabelText('Plages');
    const submit = screen.getByRole('button', { name: 'Télécharger les parties' });
    expect(submit).toHaveClass('button-primary');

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

    await user.click(await screen.findByRole('radio', { name: 'Toutes les N pages' }));
    const size = screen.getByLabelText('Pages par partie');
    await user.clear(size);
    await user.type(size, '0');
    await user.click(screen.getByRole('button', { name: 'Télécharger les parties' }));
    expect(size).toHaveAccessibleDescription(/nombre entier/);

    await user.clear(size);
    await user.type(size, '2');
    await user.click(screen.getByRole('button', { name: 'Télécharger les parties' }));
    await user.click(screen.getByRole('radio', { name: 'Page par page' }));
    await user.click(screen.getByRole('button', { name: 'Télécharger les parties' }));
    await user.click(screen.getByRole('radio', { name: 'Par plages, une partie par plage' }));

    expect(gateway.splits.map((parts) => parts.length)).toEqual([2, 3]);
  });

  it('shows a download failure in plain words (E9)', async () => {
    const { user, gateway } = setup();
    await drop(user, pdf('a.pdf', 1));
    vi.spyOn(gateway, 'build').mockRejectedValue(new PdfError('write-failed', 'x'));

    await user.click(await screen.findByRole('button', { name: 'Télécharger le PDF' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Le PDF n’a pas pu être créé.');
    expect(saveFile).not.toHaveBeenCalled();
  });

  it('loads the example, and clears everything on demand (A6)', async () => {
    const { user, loadExample } = setup();

    await user.click(screen.getByRole('button', { name: 'Essayer avec un exemple' }));
    expect(loadExample).toHaveBeenCalled();
    expect(await screen.findAllByRole('checkbox', { name: /^Page/ })).toHaveLength(6);

    await user.click(
      screen.getByRole('button', { name: 'Tout désélectionner' })
        .previousElementSibling as HTMLElement,
    );
    await user.click(screen.getByRole('button', { name: 'Tout désélectionner' }));
    await user.click(screen.getByRole('button', { name: 'Tout vider' }));
    expect(screen.queryAllByRole('checkbox', { name: /^Page/ })).toHaveLength(0);
  });

  it('says so when the example cannot be loaded', async () => {
    const { user } = setup(
      'organize',
      vi.fn(() => Promise.reject(new Error('offline'))),
    );

    await user.click(screen.getByRole('button', { name: 'Essayer avec un exemple' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('L’exemple n’a pas pu être chargé.');
  });
});
