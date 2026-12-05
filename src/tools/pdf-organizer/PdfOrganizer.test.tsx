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

type User = ReturnType<typeof userEvent.setup>;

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

async function drop(user: User, ...files: File[]): Promise<void> {
  await user.upload(screen.getByLabelText(/^(Choose PDF files|Add PDF files)$/), files);
}

/** The pages of the new PDF: the options of the grid. */
function pages(): HTMLElement[] {
  return screen.queryAllByRole('option');
}

function page(name: string | RegExp): HTMLElement {
  return screen.getByRole('option', { name });
}

function indexes(session: PdfOrganizerSession): number[] {
  return session.getState().sequence.pages.map((one) => one.pageIndex);
}

/** The parts of a split, drawn on the grid. */
function partGroups(): HTMLElement[] {
  const grid = screen.queryByRole('listbox');
  return grid === null ? [] : within(grid).queryAllByRole('group');
}

/** The actions panel on the right (on a computer). */
function panel() {
  return within(screen.getByRole('complementary', { name: 'Actions' }));
}

async function openSection(user: User, name: string | RegExp): Promise<void> {
  const button = panel().getByRole('button', { name });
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
    it('shows the compact band, the drop zone, three uses and the example (D-045)', () => {
      setup('merge');

      expect(screen.getByRole('heading', { level: 1, name: 'Organize PDF' })).toBeInTheDocument();
      expect(screen.getByText(aliasFor('merge').description.en)).toBeInTheDocument();
      // The breadcrumb lives in the top bar of the site, not in the band.
      expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
      expect(
        screen.getByRole('heading', { level: 2, name: 'Drop your PDF files here' }),
      ).toBeInTheDocument();
      expect(screen.getByLabelText('Choose PDF files')).toHaveAttribute('type', 'file');
      const uses = within(screen.getByRole('list', { name: 'What you can do' }));
      expect(uses.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
        expect.stringMatching(/^Merge/),
        expect.stringMatching(/^Split/),
        expect.stringMatching(/^Put in order/),
      ]);
      expect(screen.getByRole('heading', { name: 'How it works' })).toBeInTheDocument();
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
      expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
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

    it('loads the example, and empties the new PDF on demand without losing the files (A6)', async () => {
      const { user, loadExample } = setup();

      await user.click(
        screen.getAllByRole('button', { name: 'Try with an example' })[0] as HTMLElement,
      );
      expect(loadExample).toHaveBeenCalled();
      expect(await screen.findAllByRole('option')).toHaveLength(6);

      await openSection(user, 'All pages');
      await user.click(panel().getByRole('button', { name: 'Empty the new PDF' }));
      expect(pages()).toHaveLength(0);
      expect(screen.getByText('The new PDF is empty.')).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('All pages removed. Ctrl+Z to undo.');
      expect(panel().getByRole('button', { name: /^exemple\.pdf/ })).toBeInTheDocument();
      expect(panel().getByRole('button', { name: 'Empty the new PDF' })).toBeDisabled();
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
    it('shows the pages of every dropped file in one grid, with their file (D-045)', async () => {
      const { user } = setup();

      await drop(user, pdf('a.pdf', 2), pdf('b.pdf', 1));

      expect(await screen.findByText('2 files added.')).toBeInTheDocument();
      expect(screen.getByRole('listbox', { name: /^Pages of the new PDF/ })).toHaveAttribute(
        'aria-multiselectable',
        'true',
      );
      expect(pages()).toHaveLength(3);
      const third = page('Page 3: page 1 of b.pdf');
      expect(third).toHaveTextContent('3');
      expect(third).toHaveTextContent('B');
      expect(third).toHaveTextContent('b.pdf · p. 1');
      expect(screen.getByRole('status')).toHaveTextContent('3 pages · 2 files');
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

    it('takes files dropped on the work area once some are loaded', async () => {
      const { user } = setup();
      await drop(user, pdf('a.pdf', 1));
      const area = (await screen.findByRole('listbox')).closest('.org-work') as HTMLElement;

      fireEvent.dragOver(area, { dataTransfer: { types: ['Files'] } });
      fireEvent.drop(area, { dataTransfer: { files: [pdf('b.pdf', 2)], types: ['Files'] } });

      expect(await screen.findByText('1 file added.')).toBeInTheDocument();
      expect(pages()).toHaveLength(3);
    });

    it('explains why a file was refused and keeps the others (E1)', async () => {
      const { user } = setup();

      await drop(user, new File(['hello'], 'photo.pdf'), pdf('a.pdf', 1));

      expect(await screen.findByRole('alert')).toHaveTextContent('photo.pdf');
      expect(screen.getByRole('alert')).toHaveTextContent('is not a PDF.');
      expect(pages()).toHaveLength(1);
    });

    it('lists the files in the panel, unfolds their pages and fades those left out (D-045)', async () => {
      const { user } = setup();
      await drop(user, pdf('a.pdf', 2));
      await user.click(await screen.findByRole('option', { name: 'Page 2: page 2 of a.pdf' }));
      await user.click(panel().getByRole('button', { name: 'Remove' }));

      const file = panel().getByRole('button', { name: /^a\.pdf/ });
      expect(file).toHaveTextContent('2 pages · 1 KB');
      expect(file).toHaveAttribute('aria-expanded', 'false');
      await user.click(file);

      expect(file).toHaveAttribute('aria-expanded', 'true');
      expect(panel().getByText('Click a page to add it at the end.')).toBeInTheDocument();
      expect(
        panel().getByRole('button', { name: 'Add page 2 of a.pdf (not in the new PDF)' }),
      ).toHaveClass('is-unused');
    });

    it('adds a page of a file at the end when it is clicked, or every page (D-040)', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 3));
      await user.click(await panel().findByRole('button', { name: /^a\.pdf/ }));

      await user.click(panel().getByRole('button', { name: 'Add page 2 of a.pdf' }));
      expect(screen.getByRole('status')).toHaveTextContent('Page 2 added at the end.');
      await user.click(panel().getByRole('button', { name: 'Add all' }));

      expect(indexes(session)).toEqual([0, 1, 2, 1, 0, 1, 2]);
    });

    it('inserts a page of a file where it is dropped in the grid', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 3));
      await user.click(await panel().findByRole('button', { name: /^a\.pdf/ }));
      const sourcePage = panel().getByRole('button', { name: 'Add page 3 of a.pdf' });
      const target = pages()[0] as HTMLElement;

      fireEvent.dragStart(sourcePage, { dataTransfer: { effectAllowed: '' } });
      fireEvent.dragOver(target);
      expect(target).toHaveClass('is-drop-before');
      fireEvent.drop(target);

      expect(indexes(session)).toEqual([2, 0, 1, 2]);
      expect(pages()[0]).not.toHaveClass('is-drop-before');
    });

    it('removes a whole file', async () => {
      const { user } = setup('merge');
      await drop(user, pdf('a.pdf', 1), pdf('b.pdf', 1));

      await user.click(await panel().findByRole('button', { name: 'Remove a.pdf' }));

      expect(panel().queryByRole('button', { name: /^a\.pdf/ })).not.toBeInTheDocument();
      expect(pages()).toHaveLength(1);
      expect(forgetThumbnails).toHaveBeenCalledWith('s1');
    });
  });

  describe('selecting pages', () => {
    it('selects with a click, a run with Shift+click, and says how many in the panel', async () => {
      const { user } = setup();
      await drop(user, pdf('a.pdf', 4));
      await screen.findAllByRole('option');
      expect(panel().getByRole('button', { name: 'No page selected' })).toBeInTheDocument();
      expect(panel().getByRole('button', { name: 'Keep only' })).toBeDisabled();

      await user.click(pages()[0] as HTMLElement);
      await user.keyboard('{Shift>}');
      await user.click(pages()[2] as HTMLElement);
      await user.keyboard('{/Shift}');

      expect(pages().map((one) => one.getAttribute('aria-selected'))).toEqual([
        'true',
        'true',
        'true',
        'false',
      ]);
      expect(panel().getByRole('button', { name: '3 pages selected' })).toBeInTheDocument();
      expect(panel().getByRole('button', { name: 'Keep only' })).toBeEnabled();
      expect(screen.getByRole('status')).toHaveTextContent('4 pages · 1 file · 3 selected');
    });

    it('selects all or none from the panel, and folds the section', async () => {
      const { user } = setup();
      await drop(user, pdf('a.pdf', 3));
      await screen.findAllByRole('option');

      await user.click(panel().getByRole('button', { name: 'Select all' }));
      expect(panel().getByRole('button', { name: '3 pages selected' })).toHaveAttribute(
        'aria-expanded',
        'true',
      );
      await user.click(panel().getByRole('button', { name: 'None' }));
      expect(panel().getByRole('button', { name: 'No page selected' })).toBeInTheDocument();

      await user.click(panel().getByRole('button', { name: 'No page selected' }));
      expect(panel().queryByRole('button', { name: 'Keep only' })).not.toBeInTheDocument();
    });

    it('selects pages typed by number, and explains a wrong range (A3, E7)', async () => {
      const { user } = setup();
      await drop(user, pdf('a.pdf', 5));
      const field = await panel().findByLabelText('Select by number');
      expect(field).toHaveAccessibleDescription('Handy for a long PDF.');

      await user.type(field, '9');
      await user.click(panel().getByRole('button', { name: 'Select' }));
      expect(field).toHaveAttribute('aria-invalid', 'true');
      expect(field).toHaveAccessibleDescription(/the document only has 5 pages/);

      await user.clear(field);
      await user.type(field, '2-3{Enter}');
      expect(field).toHaveAttribute('aria-invalid', 'false');
      expect(panel().getByRole('button', { name: '2 pages selected' })).toBeInTheDocument();
      await user.click(panel().getByRole('button', { name: 'Keep only' }));
      expect(pages()).toHaveLength(2);
      expect(screen.getByRole('status')).toHaveTextContent('3 pages removed. Ctrl+Z to undo.');
    });
  });

  describe('actions of the panel', () => {
    it('rotates, duplicates, moves and removes the selected pages (A8, A11)', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 3));
      await user.click(await screen.findByRole('option', { name: 'Page 2: page 2 of a.pdf' }));

      await user.click(panel().getByRole('button', { name: 'Rotate right' }));
      expect(page('Page 2: page 2 of a.pdf, rotated 90°')).toHaveAttribute('aria-selected', 'true');
      expect(page(/rotated 90°/)).toHaveTextContent('90°');
      await user.click(panel().getByRole('button', { name: 'Rotate left' }));
      await user.click(panel().getByRole('button', { name: 'Rotate left' }));
      expect(page(/rotated 270°/)).toBeInTheDocument();

      await user.click(panel().getByRole('button', { name: 'To the start' }));
      expect(indexes(session)).toEqual([1, 0, 2]);
      await user.click(panel().getByRole('button', { name: 'To the end' }));
      expect(indexes(session)).toEqual([0, 2, 1]);
      await user.click(panel().getByRole('button', { name: 'Duplicate' }));
      expect(indexes(session)).toEqual([0, 2, 1, 1]);
      await user.click(panel().getByRole('button', { name: 'Remove' }));

      // The selection stays on the original page: its copy is kept.
      expect(indexes(session)).toEqual([0, 2, 1]);
      expect(screen.getByRole('status')).toHaveTextContent(
        'Page 2 of a.pdf removed. Ctrl+Z to undo.',
      );
    });

    it('reverses, adds a blank page and undoes (A5, A12)', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 3));
      await openSection(user, 'All pages');

      await user.click(panel().getByRole('button', { name: 'Reverse the order' }));
      expect(indexes(session)).toEqual([2, 1, 0]);
      // Nothing selected: at the end.
      await user.click(panel().getByRole('button', { name: 'Blank page' }));
      expect(page('Page 4: blank page')).toHaveTextContent('Blank page');
      // After the last selected page.
      await user.click(page('Page 1: page 3 of a.pdf'));
      await user.click(panel().getByRole('button', { name: 'Blank page' }));
      expect(page('Page 2: blank page')).toBeInTheDocument();

      await user.keyboard('{Control>}z{/Control}');
      expect(pages()).toHaveLength(4);
      await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
      expect(pages()).toHaveLength(5);
      await user.click(screen.getByRole('button', { name: 'Undo (Ctrl+Z)' }));
      expect(pages()).toHaveLength(4);
      await user.click(screen.getByRole('button', { name: 'Redo (Ctrl+Y)' }));
      expect(pages()).toHaveLength(5);
      expect(screen.getByRole('button', { name: 'Redo (Ctrl+Y)' })).toBeDisabled();
    });

    it('selects the odd or the even pages, then acts on them (A14)', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 5));
      await openSection(user, 'All pages');

      await user.click(panel().getByRole('button', { name: 'Odd pages' }));
      expect(pages()).toHaveLength(5);
      expect(panel().getByRole('button', { name: '3 pages selected' })).toBeInTheDocument();
      await user.click(panel().getByRole('button', { name: 'Even pages' }));
      expect(session.getState().selection.positions).toEqual([1, 3]);

      await user.click(panel().getByRole('button', { name: 'Keep only' }));
      expect(indexes(session)).toEqual([1, 3]);
    });

    it('says so when a change would make the new PDF too long (D-029)', async () => {
      const gateway = new FakeGateway();
      const limits = new PdfLimits({
        maxFileBytes: 1024,
        maxTotalBytes: 4096,
        maxFiles: 3,
        maxTotalPages: 4,
      });
      const user = userEvent.setup();
      render(
        <PdfOrganizer
          alias={aliasFor('organize')}
          session={new PdfOrganizerSession(gateway, limits)}
          thumbnails={thumbnails}
          limits={limits}
          loadExample={() => Promise.resolve(pdf('exemple.pdf', 1))}
        />,
      );
      await drop(user, pdf('a.pdf', 3));

      await user.click(panel().getByRole('button', { name: 'Select all' }));
      await user.click(panel().getByRole('button', { name: 'Duplicate' }));

      expect(pages()).toHaveLength(3);
      expect(screen.getByRole('alert')).toHaveTextContent(
        'The new PDF cannot have more than 4 pages.',
      );
    });
  });

  describe('the grid with a keyboard', () => {
    async function grid(count = 4) {
      const context = setup();
      await drop(context.user, pdf('a.pdf', count));
      const first = (await screen.findAllByRole('option'))[0] as HTMLElement;
      return { ...context, first };
    }

    it('is one tab stop; arrows, Home and End move the focus', async () => {
      const { user, first } = await grid();

      expect(pages().map((one) => one.tabIndex)).toEqual([0, -1, -1, -1]);
      first.focus();
      await user.keyboard('{ArrowRight}{ArrowRight}');
      expect(pages()[2]).toHaveFocus();
      await user.keyboard('{ArrowLeft}');
      expect(pages()[1]).toHaveFocus();
      expect(pages().map((one) => one.tabIndex)).toEqual([-1, 0, -1, -1]);
      await user.keyboard('{End}');
      expect(pages()[3]).toHaveFocus();
      await user.keyboard('{Home}');
      expect(first).toHaveFocus();
    });

    it('selects with Space or Enter, extends with Shift, all with Ctrl+A, none with Escape', async () => {
      const { user, first } = await grid();
      first.focus();

      await user.keyboard(' ');
      expect(first).toHaveAttribute('aria-selected', 'true');
      await user.keyboard('{Shift>}{ArrowRight}{ArrowRight}{/Shift}');
      expect(panel().getByRole('button', { name: '3 pages selected' })).toBeInTheDocument();
      await user.keyboard('{Escape}');
      expect(panel().getByRole('button', { name: 'No page selected' })).toBeInTheDocument();
      await user.keyboard('{Enter}');
      expect(pages()[2]).toHaveAttribute('aria-selected', 'true');
      await user.keyboard('{Control>}a{/Control}');
      expect(panel().getByRole('button', { name: '4 pages selected' })).toBeInTheDocument();
    });

    it('moves the selected pages, or the focused one, with Alt and the arrows', async () => {
      const { user, session, first } = await grid(3);
      first.focus();

      await user.keyboard('{Alt>}{ArrowRight}{/Alt}');
      expect(indexes(session)).toEqual([1, 0, 2]);
      expect(page('Page 2: page 1 of a.pdf')).toHaveFocus();

      await user.click(page('Page 3: page 3 of a.pdf'));
      await user.keyboard('{Alt>}{ArrowLeft}{/Alt}');
      expect(indexes(session)).toEqual([1, 2, 0]);
      expect(page('Page 2: page 3 of a.pdf')).toHaveFocus();
    });

    it('rotates with R and Shift+R, copies with Ctrl+D, removes with Delete', async () => {
      const { user, session, first } = await grid(3);
      first.focus();

      await user.keyboard('r');
      expect(session.getState().sequence.at(0)?.rotation.degrees).toBe(90);
      await user.keyboard('{Shift>}R{/Shift}{Shift>}R{/Shift}');
      expect(session.getState().sequence.at(0)?.rotation.degrees).toBe(270);
      await user.keyboard('{Control>}d{/Control}');
      expect(indexes(session)).toEqual([0, 0, 1, 2]);
      await user.keyboard('{Delete}');
      expect(indexes(session)).toEqual([0, 1, 2]);
      // The focus stays in the grid, on the page that took the place of the removed one.
      expect(pages()[0]).toHaveFocus();
    });

    it('acts on every selected page when the focused page is one of them', async () => {
      const { user, session } = await grid(3);
      await user.click(pages()[0] as HTMLElement);
      await user.click(pages()[1] as HTMLElement);

      await user.keyboard('{Delete}');

      expect(indexes(session)).toEqual([2]);
    });
  });

  describe('menu of a page (A10)', () => {
    async function loaded() {
      const context = setup();
      await drop(context.user, pdf('a.pdf', 3));
      await screen.findAllByRole('option');
      return context;
    }

    it('opens with the Menu key, takes the focus and gives it back with Escape', async () => {
      const { user } = await loaded();
      const second = page('Page 2: page 2 of a.pdf');
      second.focus();

      await user.keyboard('{ContextMenu}');
      const menu = screen.getByRole('menu', { name: 'Actions for page 2' });
      const items = within(menu).getAllByRole('menuitem');
      expect(items.map((item) => item.textContent)).toEqual([
        expect.stringMatching(/^Rotate left/),
        expect.stringMatching(/^Rotate right/),
        expect.stringMatching(/^Duplicate/),
        'Blank page after',
        'Move to the start',
        'Move to the end',
        expect.stringMatching(/^Remove/),
      ]);
      expect(items[0]).toHaveFocus();
      expect(items[1]).toHaveAttribute('aria-keyshortcuts', 'R');
      await user.keyboard('{ArrowUp}');
      expect(items[6]).toHaveFocus();
      await user.keyboard('{ArrowDown}');
      expect(items[0]).toHaveFocus();
      await user.keyboard('{End}');
      expect(items[6]).toHaveFocus();
      await user.keyboard('{Home}');
      expect(items[0]).toHaveFocus();

      await user.keyboard('{Escape}');
      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
      expect(second).toHaveFocus();
    });

    it('opens with Shift+F10 too, and closes with Tab', async () => {
      const { user } = await loaded();
      page('Page 1: page 1 of a.pdf').focus();

      await user.keyboard('{Shift>}{F10}{/Shift}');
      expect(screen.getByRole('menu')).toBeInTheDocument();
      await user.tab();

      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });

    it('opens on a right click, acts on that page alone and follows it with the focus', async () => {
      const { user, session } = await loaded();
      await user.click(page('Page 1: page 1 of a.pdf'));

      await user.pointer({ keys: '[MouseRight]', target: page('Page 3: page 3 of a.pdf') });
      await user.click(screen.getByRole('menuitem', { name: 'Move to the start' }));

      expect(indexes(session)).toEqual([2, 0, 1]);
      expect(page('Page 1: page 3 of a.pdf')).toHaveFocus();
      expect(session.getState().selection.positions).toEqual([1]);
    });

    it('opens from the ⋯ button and puts a blank page after the page (A12)', async () => {
      const { user, session } = await loaded();

      await user.click(screen.getByTitle('Actions for page 1'));
      await user.click(screen.getByRole('menuitem', { name: 'Blank page after' }));

      expect(session.getState().sequence.at(1)?.isBlank).toBe(true);
      expect(page('Page 2: blank page')).toHaveFocus();
    });

    it('rotates, duplicates, moves to the end and removes from the menu', async () => {
      const { user, session } = await loaded();
      const open = async (name: string): Promise<void> => {
        page(name).focus();
        await user.keyboard('{ContextMenu}');
      };

      await open('Page 1: page 1 of a.pdf');
      await user.click(screen.getByRole('menuitem', { name: /^Rotate right/ }));
      await open('Page 1: page 1 of a.pdf, rotated 90°');
      await user.click(screen.getByRole('menuitem', { name: /^Rotate left/ }));
      expect(session.getState().sequence.at(0)?.rotation.degrees).toBe(0);
      await open('Page 1: page 1 of a.pdf');
      await user.click(screen.getByRole('menuitem', { name: /^Duplicate/ }));
      await open('Page 1: page 1 of a.pdf');
      await user.click(screen.getByRole('menuitem', { name: 'Move to the end' }));
      expect(indexes(session)).toEqual([0, 1, 2, 0]);
      await open('Page 4: page 1 of a.pdf');
      await user.click(screen.getByRole('menuitem', { name: /^Remove/ }));

      expect(indexes(session)).toEqual([0, 1, 2]);
    });

    it('closes on a click elsewhere', async () => {
      const { user } = await loaded();
      page('Page 1: page 1 of a.pdf').focus();
      await user.keyboard('{ContextMenu}');

      await user.click(screen.getByRole('heading', { level: 1 }));

      expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    });
  });

  describe('drag and drop in the grid', () => {
    it('moves a page where it is dropped', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 3));
      const items = await screen.findAllByRole('option');

      fireEvent.dragStart(items[0] as HTMLElement, { dataTransfer: { effectAllowed: '' } });
      fireEvent.dragOver(items[2] as HTMLElement);
      fireEvent.drop(items[2] as HTMLElement);

      expect(indexes(session)).toEqual([1, 0, 2]);
    });
  });

  describe('zoom (A13)', () => {
    it('makes the thumbnails smaller or larger, over three steps', async () => {
      const { user } = setup();
      await drop(user, pdf('a.pdf', 2));
      const grid = await screen.findByRole('listbox');
      const smaller = screen.getByRole('button', { name: 'Smaller thumbnails' });
      const larger = screen.getByRole('button', { name: 'Larger thumbnails' });
      expect(grid).toHaveClass('zoom-1');

      await user.click(smaller);
      expect(grid).toHaveClass('zoom-0');
      expect(smaller).toBeDisabled();
      await user.click(larger);
      await user.click(larger);
      expect(grid).toHaveClass('zoom-2');
      expect(larger).toBeDisabled();
    });
  });

  describe('splitting (A15)', () => {
    it('turns on with the switch, shows the parts on the pages and saves them in a ZIP', async () => {
      const { user, gateway } = setup();
      await drop(user, pdf('devis.pdf', 10));
      const toggle = await panel().findByRole('switch', { name: 'Split into several files' });
      expect(toggle).toHaveAttribute('aria-checked', 'false');
      expect(screen.queryByRole('radio')).not.toBeInTheDocument();

      await user.click(toggle);
      expect(toggle).toHaveAttribute('aria-checked', 'true');
      await user.click(panel().getByRole('radio', { name: 'Every N pages' }));
      const size = panel().getByLabelText('Pages per part');
      await user.clear(size);
      await user.type(size, '4');

      const parts = partGroups();
      expect(parts).toHaveLength(3);
      expect(parts[0]).toHaveAccessibleName('Part 1 pages 1 to 4 devis-part-01.pdf');
      expect(within(parts[2] as HTMLElement).getAllByRole('option')).toHaveLength(2);
      expect(panel().getByText(/pages 1-4, 5-8, 9-10\./)).toHaveTextContent(
        '3 files: pages 1-4, 5-8, 9-10. Click between two pages to cut by hand.',
      );
      expect(screen.getByRole('status')).toHaveTextContent('10 pages · 3 parts');
      expect(screen.getByLabelText('Name of the new PDF')).toHaveValue('devis-split');

      await user.click(screen.getByRole('button', { name: 'Save 3 PDFs (ZIP)' }));
      expect(gateway.splits[0]?.map((part) => part.name)).toEqual([
        'devis-part-01.pdf',
        'devis-part-02.pdf',
        'devis-part-03.pdf',
      ]);
      expect(saveFile).toHaveBeenCalledWith(
        new Uint8Array([2]),
        'devis-split.zip',
        'application/zip',
      );

      await user.click(toggle);
      expect(partGroups()).toHaveLength(0);
      expect(screen.getByRole('button', { name: 'Save the PDF' })).toBeEnabled();
    });

    it('cuts by hand between two pages, or takes a cut away', async () => {
      const { user } = setup();
      await drop(user, pdf('devis.pdf', 6));
      await user.click(await panel().findByRole('switch'));
      await user.click(panel().getByRole('radio', { name: 'Every N pages' }));
      await user.clear(panel().getByLabelText('Pages per part'));
      await user.type(panel().getByLabelText('Pages per part'), '4');

      await user.click(screen.getByTitle('Cut before page 3'));
      expect(panel().getByRole('radio', { name: 'By ranges, one part per range' })).toBeChecked();
      expect(panel().getByLabelText('Ranges')).toHaveValue('1-2, 3-4, 5-6');
      expect(partGroups()).toHaveLength(3);

      await user.click(screen.getAllByTitle('Remove this cut')[0] as HTMLElement);
      expect(panel().getByLabelText('Ranges')).toHaveValue('1-4, 5-6');
    });

    it('cuts by hand before any range is typed, but not over ranges out of order', async () => {
      const { user } = setup('split');
      await drop(user, pdf('devis.pdf', 4));

      await user.click(await screen.findByTitle('Cut before page 3'));
      expect(panel().getByLabelText('Ranges')).toHaveValue('1-2, 3-4');

      await user.clear(panel().getByLabelText('Ranges'));
      await user.type(panel().getByLabelText('Ranges'), '3-4, 1-2');
      expect(screen.queryByTitle(/^Cut before page/)).not.toBeInTheDocument();
    });

    it('opens on the "split" address, and explains a wrong range next to its field (A2)', async () => {
      const { user, gateway } = setup('split');
      await drop(user, pdf('devis.pdf', 4));
      const ranges = await panel().findByLabelText('Ranges');
      expect(panel().getByRole('switch')).toHaveAttribute('aria-checked', 'true');

      await user.type(ranges, '3-1');
      expect(partGroups()).toHaveLength(0);
      await user.click(screen.getByRole('button', { name: 'Save the parts' }));
      expect(ranges).toHaveAccessibleDescription(/the start must come before the end/);

      await user.clear(ranges);
      await user.type(ranges, '1-2, 3-4');
      await user.click(screen.getByRole('button', { name: 'Save 2 PDFs (ZIP)' }));
      expect(gateway.splits[0]?.map((part) => part.name)).toEqual([
        'devis-p1-2.pdf',
        'devis-p3-4.pdf',
      ]);
    });

    it('does not draw ranges out of order on the pages, and lists them in the summary', async () => {
      const { user } = setup('split');
      await drop(user, pdf('devis.pdf', 4));

      await user.type(await panel().findByLabelText('Ranges'), '4, 1-2');

      expect(partGroups()).toHaveLength(0);
      expect(panel().getByText(/pages 4, 1-2\./)).toHaveTextContent('2 files: pages 4, 1-2.');
    });

    it('checks the number of pages per part, and splits page by page', async () => {
      const { user, gateway } = setup('split');
      await drop(user, pdf('devis.pdf', 3));
      await user.click(await panel().findByRole('radio', { name: 'Every N pages' }));
      const size = panel().getByLabelText('Pages per part');

      await user.clear(size);
      await user.type(size, '0');
      await user.click(screen.getByRole('button', { name: 'Save the parts' }));
      expect(size).toHaveAccessibleDescription(/whole number/);

      await user.click(panel().getByRole('radio', { name: 'Page by page' }));
      await user.click(screen.getByRole('button', { name: 'Save 3 PDFs (ZIP)' }));
      expect(gateway.splits.map((parts) => parts.length)).toEqual([3]);
    });
  });

  describe('saving', () => {
    it('saves the merged PDF, named after the first file', async () => {
      const { user } = setup('merge');
      await drop(user, pdf('devis.pdf', 2), pdf('b.pdf', 1));

      expect(await screen.findByLabelText('Name of the new PDF')).toHaveValue('devis-merged');
      await user.click(screen.getByRole('button', { name: 'Save the PDF' }));

      expect(saveFile).toHaveBeenCalledWith(
        new Uint8Array([1]),
        'devis-merged.pdf',
        'application/pdf',
      );
      expect(await screen.findByText(/Ready: devis-merged\.pdf/)).toBeInTheDocument();
    });

    it('renames the new PDF in the toolbar; Escape keeps the old name (A9)', async () => {
      const { user } = setup();
      await drop(user, pdf('devis.pdf', 1));
      const field = await screen.findByLabelText('Name of the new PDF');

      await user.clear(field);
      await user.type(field, 'oublié{Escape}');
      expect(field).toHaveValue('devis-organized');

      await user.clear(field);
      await user.type(field, 'Contrat complet{Enter}');
      expect(field).toHaveValue('Contrat complet');
      await user.click(screen.getByRole('button', { name: 'Save the PDF' }));

      expect(saveFile).toHaveBeenCalledWith(
        new Uint8Array([1]),
        'Contrat complet.pdf',
        'application/pdf',
      );
    });

    it('cannot save an empty new PDF (E8)', async () => {
      const { user } = setup();
      await drop(user, pdf('a.pdf', 1));

      await user.click(await screen.findByRole('option'));
      await user.keyboard('{Delete}');

      expect(screen.getByText('The new PDF is empty.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Save the PDF' })).toBeDisabled();
    });

    it('shows a saving failure in plain words (E9)', async () => {
      const { user, gateway } = setup();
      await drop(user, pdf('a.pdf', 1));
      vi.spyOn(gateway, 'build').mockRejectedValue(new PdfError('write-failed', 'x'));

      await user.click(await screen.findByRole('button', { name: 'Save the PDF' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('The PDF could not be created.');
      expect(saveFile).not.toHaveBeenCalled();
    });
  });

  describe('on a phone (A16)', () => {
    it('opens the actions in a drawer, section by section, and closes it', async () => {
      const { user, session } = setup();
      await drop(user, pdf('a.pdf', 3));
      await user.click(await screen.findByRole('option', { name: 'Page 1: page 1 of a.pdf' }));
      const actions = screen.getByRole('button', { name: 'Actions' });

      await user.click(actions);
      const drawer = within(screen.getByRole('dialog', { name: '1 page selected' }));
      expect(actions).toHaveAttribute('aria-expanded', 'true');
      await user.click(drawer.getByRole('button', { name: 'Rotate right' }));
      expect(session.getState().sequence.at(0)?.rotation.degrees).toBe(90);

      await user.click(drawer.getByRole('button', { name: 'All pages' }));
      await user.click(drawer.getByRole('button', { name: 'Reverse the order' }));
      expect(indexes(session)).toEqual([2, 1, 0]);
      await user.click(drawer.getByRole('button', { name: 'Back' }));
      await user.click(drawer.getByRole('button', { name: 'Close' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(actions).toHaveFocus();
    });

    it('asks for the name in the save window', async () => {
      const { user } = setup();
      await drop(user, pdf('devis.pdf', 2));

      await user.click(await screen.findByRole('button', { name: 'Save' }));
      const dialog = within(screen.getByRole('dialog', { name: 'Save' }));
      const field = dialog.getByLabelText('Name of the new PDF');
      expect(field).toHaveValue('devis-organized');
      await user.clear(field);
      await user.type(field, 'court');
      await user.click(dialog.getByRole('button', { name: 'Save the PDF' }));

      expect(saveFile).toHaveBeenCalledWith(new Uint8Array([1]), 'court.pdf', 'application/pdf');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('on a phone, a split that cannot be made (A16, E7)', () => {
    async function saveWindow(user: User): Promise<HTMLElement> {
      await user.click(screen.getByRole('button', { name: 'Save' }));
      return screen.getByRole('dialog', { name: 'Save' });
    }

    it('keeps the save window open and explains a wrong number of pages per part', async () => {
      const { user, gateway } = setup('split');
      await drop(user, pdf('devis.pdf', 4));
      await user.click(await panel().findByRole('radio', { name: 'Every N pages' }));
      await user.clear(panel().getByLabelText('Pages per part'));
      await user.type(panel().getByLabelText('Pages per part'), '0');

      const dialog = within(await saveWindow(user));
      await user.click(dialog.getByRole('button', { name: 'Save the parts' }));

      expect(screen.getByRole('dialog', { name: 'Save' })).toBeInTheDocument();
      expect(dialog.getByText(/whole number/)).toBeInTheDocument();
      expect(gateway.splits).toHaveLength(0);
      expect(saveFile).not.toHaveBeenCalled();
    });

    it.each([
      ['abc', /is not a page number/],
      ['99', /only has 4 pages/],
    ])('keeps it open and explains the ranges “%s”', async (ranges, explanation) => {
      const { user } = setup('split');
      await drop(user, pdf('devis.pdf', 4));
      await user.type(await panel().findByLabelText('Ranges'), ranges);

      const dialog = within(await saveWindow(user));
      await user.click(dialog.getByRole('button', { name: 'Save the parts' }));

      expect(screen.getByRole('dialog', { name: 'Save' })).toBeInTheDocument();
      expect(dialog.getByText(explanation)).toBeInTheDocument();
    });

    it('closes the save window once a valid split is saved', async () => {
      const { user, gateway } = setup('split');
      await drop(user, pdf('devis.pdf', 4));
      await user.type(await panel().findByLabelText('Ranges'), '1-2, 3-4');

      const dialog = within(await saveWindow(user));
      await user.click(dialog.getByRole('button', { name: 'Save 2 PDFs (ZIP)' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(gateway.splits).toHaveLength(1);
    });
  });

  describe('sections of the panel', () => {
    it('point to their content only while it is shown', async () => {
      const { user } = setup();
      await drop(user, pdf('a.pdf', 2));
      const section = await panel().findByRole('button', { name: 'All pages' });

      expect(section).not.toHaveAttribute('aria-controls');
      await user.click(section);

      const id = section.getAttribute('aria-controls') ?? '';
      expect(document.getElementById(id)).toContainElement(
        panel().getByRole('button', { name: 'Reverse the order' }),
      );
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

      await user.upload(screen.getByLabelText('Choisir des PDF'), [
        pdf('devis.pdf', 2),
        new File(['hello'], 'photo.pdf'),
      ]);

      expect(await screen.findByText('1 fichier ajouté.')).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent('n’est pas un PDF.');
      expect(screen.getByLabelText('Nom du nouveau PDF')).toHaveValue('devis-fusionne');
      expect(screen.getByRole('status')).toHaveTextContent('2 pages · 1 fichier');
      expect(
        screen.getByRole('option', { name: /^Page 1\s:\spage 1 de devis\.pdf$/ }),
      ).toBeInTheDocument();
      const actions = within(screen.getByRole('complementary', { name: 'Actions' }));
      expect(actions.getByRole('button', { name: 'Aucune page sélectionnée' })).toBeInTheDocument();

      await user.click(actions.getByRole('switch', { name: 'Découper en plusieurs fichiers' }));
      await user.click(actions.getByRole('radio', { name: 'Page par page' }));
      expect(partGroups()[0]).toHaveAccessibleName('Partie 1 page 1 devis-partie-01.pdf');
      await user.click(screen.getByRole('button', { name: 'Enregistrer 2 PDF (ZIP)' }));

      expect(saveFile).toHaveBeenCalledWith(
        new Uint8Array([2]),
        'devis-decoupe.zip',
        'application/zip',
      );
    });
  });
});
