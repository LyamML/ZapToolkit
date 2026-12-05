import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';

import { FavoritesContext } from '../../app/favorites/favoritesContext';
import { FavoritesStore } from '../../app/favorites/FavoritesStore';
import { LocaleContext } from '../../app/i18n/LocaleContext';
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
  await user.upload(screen.getByLabelText(/Drop your PDF files here|Add PDF files/), files);
}

/** The pages of the new PDF: one toggle button per page. */
function pages(): HTMLElement[] {
  return screen.queryAllByRole('button', { name: /^Page \d+:/ });
}

function indexes(session: PdfOrganizerSession): number[] {
  return session.getState().sequence.pages.map((page) => page.pageIndex);
}

async function openOptions(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  const button = screen.getByRole('button', { name: 'More options' });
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

      expect(screen.getByRole('heading', { level: 1, name: 'Organize PDF' })).toBeInTheDocument();
      expect(screen.getByText(aliasFor('merge').description.en)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'PDF' })).toHaveAttribute('href', '/pdf');
      expect(screen.queryByRole('navigation', { name: 'Tool variants' })).not.toBeInTheDocument();
      expect(screen.getByLabelText(/Drop your PDF files here/)).toHaveAttribute('type', 'file');
      expect(screen.getByRole('heading', { name: 'How it works' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Save/ })).not.toBeInTheDocument();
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

      await userEvent.click(screen.getByRole('button', { name: /^Add to favou?rites$/ }));

      expect(favorites.has(pdfOrganizer.id)).toBe(true);
      expect(screen.getByRole('button', { name: /^In your favou?rites$/ })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });

    it('loads the example, and clears everything on demand (A6)', async () => {
      const { user, loadExample } = setup();

      await user.click(
        screen.getAllByRole('button', { name: 'Try with an example' })[0] as HTMLElement,
      );
      expect(loadExample).toHaveBeenCalled();
      expect(await screen.findAllByRole('button', { name: /^Page \d+:/ })).toHaveLength(6);

      await openOptions(user);
      await user.click(screen.getByRole('button', { name: 'Empty the new PDF' }));
      expect(pages()).toHaveLength(0);
      expect(screen.getByRole('list', { name: 'Pages of exemple.pdf' })).toBeInTheDocument();
      expect(screen.queryByLabelText(/Drop your PDF files here/)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Empty the new PDF' })).toBeDisabled();
    });

    it('says so when the example cannot be loaded', async () => {
      const { user } = setup(
        'organize',
        vi.fn(() => Promise.reject(new Error('offline'))),
      );

      await user.click(
        screen.getAllByRole('button', { name: 'Try with an example' })[0] as HTMLElement,
      );

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'The example could not be loaded.',
      );
    });
  });

  describe('files', () => {
    it('lists the dropped files and the pages of the new PDF, and says so', async () => {
      const { user } = setup();

      await drop(user, pdf('a.pdf', 2), pdf('b.pdf', 1));

      expect(await screen.findByText('2 files added.')).toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'a.pdf' })).toHaveTextContent('2 pages');
      expect(pages()).toHaveLength(3);
      expect(screen.getByRole('button', { name: 'Page 3: page 1 of b.pdf' })).toBeInTheDocument();
      expect(screen.getByText('3 pages, about 1 KB')).toBeInTheDocument();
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

      expect(await screen.findByText('1 file added.')).toBeInTheDocument();
      rerender(<StrictMode>{ui}</StrictMode>);
      expect(pages()).toHaveLength(2);
    });

    it('takes PDF pasted with Ctrl+V', async () => {
      setup();

      fireEvent.paste(document, { clipboardData: { files: [pdf('a.pdf', 2)] } });

      expect(await screen.findByText('1 file added.')).toBeInTheDocument();
    });

    it('explains why a file was refused and keeps the others (E1)', async () => {
      const { user } = setup();

      await drop(user, new File(['hello'], 'photo.pdf'), pdf('a.pdf', 1));

      expect(await screen.findByRole('alert')).toHaveTextContent('photo.pdf');
      expect(screen.getByRole('alert')).toHaveTextContent('is not a PDF.');
      expect(pages()).toHaveLength(1);
    });

    it('fades the pages of a file left out of the new PDF', async () => {
      const { user } = setup();
      await drop(user, pdf('a.pdf', 2));

      await user.click(await screen.findByRole('button', { name: 'Remove page 2' }));

      const list = within(screen.getByRole('list', { name: 'Pages of a.pdf' }));
      expect(list.getAllByRole('listitem')[1]).toHaveClass('is-unused');
      expect(list.getByText('(not in the new PDF)')).toBeInTheDocument();
    });

    it('adds every page of a file again, or the pages typed (A7, E7)', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 3));

      await user.click(await screen.findByRole('button', { name: 'Add all' }));
      expect(indexes(session)).toEqual([0, 1, 2, 0, 1, 2]);

      await user.click(screen.getByRole('button', { name: 'Choose pages' }));
      const field = screen.getByLabelText('Pages to add');
      expect(field).toHaveFocus();
      await user.type(field, '9{Enter}');
      expect(field).toHaveAccessibleDescription(/the document only has 3 pages/);
      await user.clear(field);
      await user.type(field, '3, 1{Enter}');
      expect(indexes(session)).toEqual([0, 1, 2, 0, 1, 2, 2, 0]);
      expect(screen.queryByLabelText('Pages to add')).not.toBeInTheDocument();
    });

    it('adds a page of a file at the end when it is clicked (A7)', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 3));
      const list = within(await screen.findByRole('list', { name: 'Pages of a.pdf' }));

      await user.click(list.getByRole('button', { name: 'Add page 2 of a.pdf' }));
      await user.click(list.getByRole('button', { name: 'Add page 2 of a.pdf' }));

      expect(indexes(session)).toEqual([0, 1, 2, 1, 1]);
      expect(screen.getByRole('status')).toHaveTextContent('Page 2 added at the end.');
    });

    it('inserts a page of a file where it is dropped in the new PDF', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 3));
      await user.click(await screen.findByRole('button', { name: 'Remove page 3' }));
      const sourcePage = within(screen.getByRole('list', { name: 'Pages of a.pdf' })).getAllByRole(
        'listitem',
      )[2] as HTMLElement;
      const target = pages()[0]?.closest('li') as HTMLElement;

      fireEvent.dragStart(sourcePage, { dataTransfer: { effectAllowed: '' } });
      fireEvent.dragOver(target);
      expect(screen.getByText('Drag a page here to insert it')).toBeInTheDocument();
      fireEvent.drop(target);

      expect(indexes(session)).toEqual([2, 0, 1]);
      expect(screen.queryByText('Drag a page here to insert it')).not.toBeInTheDocument();
    });

    it('reorders and removes whole files (A1)', async () => {
      const { user, session } = setup('merge');
      await drop(user, pdf('a.pdf', 1), pdf('b.pdf', 1));

      await user.click(await screen.findByRole('button', { name: 'Move a.pdf down' }));
      expect(session.getState().sequence.pages.map((p) => p.sourceId)).toEqual(['s2', 's1']);
      await user.click(screen.getByRole('button', { name: 'Move a.pdf up' }));
      await user.click(screen.getByRole('button', { name: 'Remove a.pdf' }));

      expect(screen.queryByRole('region', { name: 'a.pdf' })).not.toBeInTheDocument();
      expect(forgetThumbnails).toHaveBeenCalledWith('s1');
    });
  });

  describe('pages of the new PDF', () => {
    it('selects pages with a click, a run with Shift+click, and shows the count', async () => {
      const { user } = setup();
      await drop(user, pdf('a.pdf', 4));
      await screen.findAllByRole('button', { name: /^Page \d+:/ });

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
      expect(screen.getByText('3 pages selected')).toBeInTheDocument();
    });

    it('rotates, duplicates and removes the selected pages (A8)', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 2));

      await user.click(await screen.findByRole('button', { name: 'Page 1: original page 1' }));
      const selected = within(screen.getByRole('group', { name: 'Selected pages' }));
      await user.click(selected.getByRole('button', { name: 'Rotate' }));
      expect(
        screen.getByRole('button', { name: 'Page 1: original page 1, rotated 90°' }),
      ).toHaveAttribute('aria-pressed', 'true');
      await user.click(selected.getByRole('button', { name: 'Duplicate' }));
      expect(indexes(session)).toEqual([0, 0, 1]);
      await user.click(selected.getByRole('button', { name: 'Remove' }));

      // The selection stays on the original page: its copy is kept.
      expect(indexes(session)).toEqual([0, 1]);
      expect(screen.queryByRole('group', { name: 'Selected pages' })).not.toBeInTheDocument();
    });

    it('acts on one page with the buttons on that page', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 3));

      await user.click(await screen.findByRole('button', { name: 'Rotate page 2' }));
      await user.click(screen.getByRole('button', { name: 'Duplicate page 2' }));
      expect(session.getState().sequence.at(2)?.rotation.degrees).toBe(90);
      await user.click(screen.getByRole('button', { name: 'Remove page 1' }));

      expect(indexes(session)).toEqual([1, 1, 2]);
    });

    it('keeps only the selected pages, whatever the entry point (D-039)', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 3));

      await user.click(await screen.findByRole('button', { name: 'Page 2: original page 2' }));
      await user.click(screen.getByRole('button', { name: 'Keep only' }));

      expect(indexes(session)).toEqual([1]);
    });

    it('moves the selected pages, or the focused one, with Alt and the arrows', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 3));

      const first = await screen.findByRole('button', { name: 'Page 1: original page 1' });
      first.focus();
      await user.keyboard('{Alt>}{ArrowRight}{/Alt}');
      expect(indexes(session)).toEqual([1, 0, 2]);
      expect(screen.getByRole('button', { name: 'Page 2: original page 1' })).toHaveFocus();

      await user.click(screen.getByRole('button', { name: 'Page 3: original page 3' }));
      await user.keyboard('{Alt>}{ArrowLeft}{/Alt}');
      expect(indexes(session)).toEqual([1, 2, 0]);
      await user.keyboard('{ArrowLeft}');
      expect(indexes(session)).toEqual([1, 2, 0]);
    });

    it('moves a page by drag and drop', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 3));
      const items = (await screen.findAllByRole('button', { name: /^Page \d+:/ })).map(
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

      await user.click(await screen.findByRole('button', { name: 'Remove page 1' }));

      expect(screen.getByText(/No pages yet/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Save the 0-page PDF' })).toBeDisabled();
    });
  });

  describe('more options', () => {
    it('opens above the bar and closes with Escape', async () => {
      const { user } = setup();
      await drop(user, pdf('a.pdf', 2));
      const button = await screen.findByRole('button', { name: 'More options' });

      await user.click(button);
      expect(button).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByRole('button', { name: 'Reverse the order' })).toBeVisible();

      await user.keyboard('{Escape}');
      expect(button).toHaveAttribute('aria-expanded', 'false');
      expect(button).toHaveFocus();
    });

    it('closes on a click elsewhere', async () => {
      const { user } = setup();
      await drop(user, pdf('a.pdf', 2));
      await openOptions(user);

      await user.click(screen.getByRole('heading', { name: 'Your new PDF' }));

      expect(screen.getByRole('button', { name: 'More options' })).toHaveAttribute(
        'aria-expanded',
        'false',
      );
    });

    it('selects pages by typing ranges above the pages, and explains a wrong range (A3, E7)', async () => {
      const { user } = setup();
      await drop(user, pdf('a.pdf', 5));
      const field = await screen.findByLabelText('Select by number');

      await user.type(field, '9');
      await user.click(screen.getByRole('button', { name: 'Select' }));
      expect(field).toHaveAttribute('aria-invalid', 'true');
      expect(field).toHaveAccessibleDescription(/the document only has 5 pages/);

      await user.clear(field);
      await user.type(field, '2-3{Enter}');
      expect(field).toHaveAttribute('aria-invalid', 'false');
      expect(screen.getByText('2 pages selected')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Keep only' }));
      expect(pages()).toHaveLength(2);
    });

    it('selects all, reverses, keeps odd or even pages and undoes with Ctrl+Z (A5)', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 3));
      await openOptions(user);

      await user.click(screen.getByRole('button', { name: 'Select all' }));
      expect(screen.getByText('3 pages selected')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Deselect all' }));
      await user.click(screen.getByRole('button', { name: 'Reverse the order' }));
      expect(indexes(session)).toEqual([2, 1, 0]);
      await user.click(screen.getByRole('button', { name: 'Keep odd pages' }));
      expect(pages()).toHaveLength(2);

      await user.keyboard('{Control>}z{/Control}');
      expect(pages()).toHaveLength(3);
      await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
      expect(pages()).toHaveLength(2);
      await user.click(screen.getByRole('button', { name: 'Undo' }));
      await user.click(screen.getByRole('button', { name: 'Redo' }));
      // A click on the bar closed the menu.
      await openOptions(user);
      await user.click(screen.getByRole('button', { name: 'Keep even pages' }));
      expect(pages()).toHaveLength(1);
    });

    it('holds only the less frequent actions (D-039)', async () => {
      const { user } = setup();
      await drop(user, pdf('a.pdf', 3));
      await openOptions(user);

      for (const name of ['Keep selection', 'Remove selection']) {
        expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
      }
      expect(screen.queryByLabelText('Select pages')).not.toBeInTheDocument();
      expect(screen.queryByRole('radio', { name: 'Page by page' })).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Select all' }));
      await user.click(screen.getByRole('button', { name: 'Empty the new PDF' }));
      expect(pages()).toHaveLength(0);
    });
  });

  describe('splitting', () => {
    it('opens the split choices from the bar, and closes them again (D-039)', async () => {
      const { user, gateway } = setup();
      await drop(user, pdf('devis.pdf', 2));
      const toggle = await screen.findByRole('button', { name: 'Split into several files' });
      expect(toggle).toHaveAttribute('aria-pressed', 'false');
      expect(screen.queryByRole('radio', { name: 'Page by page' })).not.toBeInTheDocument();

      await user.click(toggle);
      expect(toggle).toHaveAttribute('aria-pressed', 'true');
      await user.click(screen.getByRole('radio', { name: 'Page by page' }));
      await user.click(screen.getByRole('button', { name: 'Save the parts' }));

      expect(gateway.splits[0]?.map((part) => part.name)).toEqual([
        'devis-part-01.pdf',
        'devis-part-02.pdf',
      ]);

      await user.click(toggle);
      expect(screen.queryByRole('radio', { name: 'Page by page' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Save the 2-page PDF' })).toBeEnabled();
    });
  });

  describe('saving', () => {
    it('saves the merged PDF, named after the first file', async () => {
      const { user } = setup('merge');
      await drop(user, pdf('devis.pdf', 2), pdf('b.pdf', 1));

      expect(await screen.findByText('devis-merged.pdf')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Save the 3-page PDF' }));

      expect(saveFile).toHaveBeenCalledWith(
        new Uint8Array([1]),
        'devis-merged.pdf',
        'application/pdf',
      );
      expect(await screen.findByText(/Ready: devis-merged\.pdf/)).toBeInTheDocument();
    });

    it('renames the new PDF; Escape keeps the old name (A9)', async () => {
      const { user } = setup();
      await drop(user, pdf('devis.pdf', 1));

      await user.click(await screen.findByRole('button', { name: 'Rename' }));
      const field = screen.getByLabelText('Name of the new PDF');
      expect(field).toHaveValue('devis-organized');
      await user.clear(field);
      await user.type(field, 'oublié{Escape}');
      expect(screen.getByText('devis-organized.pdf')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Rename' }));
      await user.clear(screen.getByLabelText('Name of the new PDF'));
      await user.type(screen.getByLabelText('Name of the new PDF'), 'Contrat complet{Enter}');
      await user.click(screen.getByRole('button', { name: 'Save the 1-page PDF' }));

      expect(saveFile).toHaveBeenCalledWith(
        new Uint8Array([1]),
        'Contrat complet.pdf',
        'application/pdf',
      );
    });

    it('opens with the split choices on the "split" address, and splits by ranges (A2)', async () => {
      const { user, gateway } = setup('split');
      await drop(user, pdf('devis.pdf', 4));
      const ranges = await screen.findByLabelText('Ranges');
      expect(screen.getByRole('button', { name: 'Split into several files' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      const submit = screen.getByRole('button', { name: 'Save the parts' });

      await user.type(ranges, '3-1');
      await user.click(submit);
      expect(ranges).toHaveAccessibleDescription(/the start must come before the end/);

      await user.clear(ranges);
      await user.type(ranges, '1-2, 3-4');
      await user.click(submit);
      expect(saveFile).toHaveBeenCalledWith(
        new Uint8Array([2]),
        'devis-split.zip',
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
      const submit = await screen.findByRole('button', { name: 'Save the parts' });

      await user.click(screen.getByRole('radio', { name: 'Every N pages' }));
      const size = screen.getByLabelText('Pages per part');
      await user.clear(size);
      await user.type(size, '0');
      await user.click(submit);
      expect(size).toHaveAccessibleDescription(/whole number/);

      await user.clear(size);
      await user.type(size, '2');
      await user.click(submit);
      await user.click(screen.getByRole('radio', { name: 'Page by page' }));
      await user.click(submit);
      await user.click(screen.getByRole('radio', { name: 'By ranges, one part per range' }));

      expect(gateway.splits.map((parts) => parts.length)).toEqual([2, 3]);
    });

    it('shows a saving failure in plain words (E9)', async () => {
      const { user, gateway } = setup();
      await drop(user, pdf('a.pdf', 1));
      vi.spyOn(gateway, 'build').mockRejectedValue(new PdfError('write-failed', 'x'));

      await user.click(await screen.findByRole('button', { name: 'Save the 1-page PDF' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('The PDF could not be created.');
      expect(saveFile).not.toHaveBeenCalled();
    });
  });

  describe('in French (D-042)', () => {
    it('speaks French when the page is in French, down to the file names', async () => {
      const user = userEvent.setup();
      render(
        <LocaleContext value="fr">
          <PdfOrganizer
            alias={aliasFor('merge')}
            session={new PdfOrganizerSession(new FakeGateway())}
            thumbnails={thumbnails}
            limits={PdfLimits.standard()}
            loadExample={() => Promise.resolve(pdf('exemple.pdf', 1))}
          />
        </LocaleContext>,
      );

      expect(
        screen.getByRole('heading', { level: 1, name: 'Réorganiser PDF' }),
      ).toBeInTheDocument();
      expect(screen.getByText(aliasFor('merge').description.fr)).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Comment ça marche' })).toBeInTheDocument();

      await user.upload(screen.getByLabelText(/Dépose tes PDF ici/), [
        pdf('devis.pdf', 2),
        new File(['hello'], 'photo.pdf'),
      ]);

      expect(await screen.findByText('1 fichier ajouté.')).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent('n’est pas un PDF.');
      expect(screen.getByText('devis-fusionne.pdf')).toBeInTheDocument();
      expect(screen.getByText(/^2 pages, environ 1 Ko$/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Page 1 : page 1 d’origine' })).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Découper en plusieurs fichiers' }));
      await user.click(screen.getByRole('radio', { name: 'Page par page' }));
      await user.click(screen.getByRole('button', { name: 'Enregistrer les parties' }));

      expect(saveFile).toHaveBeenCalledWith(
        new Uint8Array([2]),
        'devis-decoupe.zip',
        'application/zip',
      );
    });
  });
});
