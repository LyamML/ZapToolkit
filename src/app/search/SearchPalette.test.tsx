import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Catalog } from '../catalog/Catalog';
import { pdfCategory } from '../catalog/testing';
import type { SearchPage } from '../catalog/ToolSearch';
import type { Locale } from '../i18n/Locale';
import { LocaleContext } from '../i18n/LocaleContext';
import { SearchPalette } from './SearchPalette';

const catalog = new Catalog([pdfCategory()]);

const PAGES: readonly SearchPage[] = [
  {
    slug: 'pdf-organizer',
    path: '/pdf/organize',
    title: { en: 'Organize PDF', fr: 'Réorganiser PDF' },
  },
  {
    slug: 'pdf-merge',
    path: '/pdf/merge',
    title: { en: 'Merge PDF files', fr: 'Fusionner des PDF' },
    keywords: ['concatenate'],
  },
];

function renderPalette(
  options: { open?: boolean; initialQuery?: string; locale?: Locale; paged?: boolean } = {},
): {
  onClose: ReturnType<typeof vi.fn>;
  onOpenTool: ReturnType<typeof vi.fn>;
} {
  const onClose = vi.fn();
  const onOpenTool = vi.fn();
  render(
    <LocaleContext value={options.locale ?? 'en'}>
      <SearchPalette
        catalog={catalog}
        pagesOf={options.paged === true ? (id) => (id === 'pdf-organizer' ? PAGES : []) : undefined}
        open={options.open ?? true}
        initialQuery={options.initialQuery ?? ''}
        onClose={onClose}
        onOpenTool={onOpenTool}
      />
    </LocaleContext>,
  );
  return { onClose, onOpenTool };
}

function field(name = 'Search for a tool'): HTMLElement {
  return screen.getByRole('combobox', { name });
}

describe('SearchPalette', () => {
  it('is a modal dialog with the search field focused', () => {
    renderPalette();

    const dialog = screen.getByRole('dialog', { name: 'Search for a tool' });
    expect(dialog).toHaveAttribute('open');
    expect(field()).toHaveFocus();
  });

  it('keeps the focus inside with Tab and Shift Tab', async () => {
    const user = userEvent.setup();
    renderPalette();
    const close = screen.getByRole('button', { name: 'Close (Esc)' });

    await user.tab();
    expect(close).toHaveFocus();
    await user.tab();
    expect(field()).toHaveFocus();
    await user.tab({ shift: true });
    expect(close).toHaveFocus();
  });

  it('shows nothing while closed', () => {
    renderPalette({ open: false });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('starts from the text typed before it opened', () => {
    renderPalette({ initialQuery: 'sig' });

    expect(field()).toHaveValue('sig');
    expect(screen.getByRole('option', { name: /Sign a PDF/ })).toBeInTheDocument();
  });

  it('lists the matching tools, with their family, in a listbox tied to the field', async () => {
    const user = userEvent.setup();
    renderPalette();

    await user.type(field(), 'pdf');

    const list = screen.getByRole('listbox', { name: 'Tools' });
    expect(field()).toHaveAttribute('aria-controls', list.id);
    expect(field()).toHaveAttribute('aria-expanded', 'true');
    expect(within(list).getAllByRole('option')).toHaveLength(4);
    expect(within(list).getAllByRole('option')[0]).toHaveTextContent('Organize PDF');
    expect(within(list).getAllByRole('option')[0]).toHaveTextContent('PDF');
    expect(screen.getByRole('status')).toHaveTextContent('4 tools');
  });

  it('marks the tools not built yet as coming soon and unavailable', async () => {
    const user = userEvent.setup();
    renderPalette();

    await user.type(field(), 'stamp');

    const option = screen.getByRole('option', { name: /Stamp a PDF/ });
    expect(option).toHaveAttribute('aria-disabled', 'true');
    expect(option).toHaveTextContent('coming soon');
  });

  it('moves the active option with the arrow keys, wrapping around', async () => {
    const user = userEvent.setup();
    renderPalette();
    await user.type(field(), 'pdf');
    const options = screen.getAllByRole('option');

    expect(field()).toHaveAttribute('aria-activedescendant', options[0]?.id);
    expect(options[0]).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{ArrowDown}');
    expect(field()).toHaveAttribute('aria-activedescendant', options[1]?.id);
    expect(options[1]).toHaveAttribute('aria-selected', 'true');
    expect(options[0]).toHaveAttribute('aria-selected', 'false');

    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(field()).toHaveAttribute('aria-activedescendant', options[3]?.id);
  });

  it('opens the active tool with Enter', async () => {
    const user = userEvent.setup();
    const { onOpenTool } = renderPalette();

    await user.type(field(), 'organize{Enter}');

    expect(onOpenTool).toHaveBeenCalledWith('/pdf/organize');
  });

  it('opens the page of the tool the query names (its alias)', async () => {
    const user = userEvent.setup();
    const { onOpenTool } = renderPalette({ paged: true });

    await user.type(field(), 'merge{Enter}');

    expect(onOpenTool).toHaveBeenCalledWith('/pdf/merge');
  });

  it('opens the page one of its keywords names', async () => {
    const user = userEvent.setup();
    const { onOpenTool } = renderPalette({ paged: true });

    await user.type(field(), 'concatenate{Enter}');

    expect(onOpenTool).toHaveBeenCalledWith('/pdf/merge');
  });

  it('does not open a tool that is not built yet', async () => {
    const user = userEvent.setup();
    const { onOpenTool } = renderPalette();

    await user.type(field(), 'sign{Enter}');
    await user.click(screen.getByRole('option', { name: /Sign a PDF/ }));

    expect(onOpenTool).not.toHaveBeenCalled();
  });

  it('opens a tool on click', async () => {
    const user = userEvent.setup();
    const { onOpenTool } = renderPalette();

    await user.type(field(), 'pdf');
    await user.click(screen.getByRole('option', { name: /Organize PDF/ }));

    expect(onOpenTool).toHaveBeenCalledWith('/pdf/organize');
  });

  it('says so when nothing matches', async () => {
    const user = userEvent.setup();
    renderPalette();

    await user.type(field(), 'xyz');

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(field()).toHaveAttribute('aria-expanded', 'false');
    expect(field()).not.toHaveAttribute('aria-activedescendant');
    expect(screen.getByRole('status')).toHaveTextContent('No tool matches “xyz”.');
  });

  it('closes with Escape or its close button', async () => {
    const user = userEvent.setup();
    const { onClose } = renderPalette();

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Close (Esc)' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('closes when clicking outside its box, not in its padding', () => {
    const { onClose } = renderPalette();
    const dialog = screen.getByRole('dialog');
    dialog.getBoundingClientRect = () => new DOMRect(100, 100, 400, 300);

    fireEvent.click(dialog, { clientX: 110, clientY: 110 });
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(dialog, { clientX: 50, clientY: 50 });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('speaks French and shows French names when the page is in French', async () => {
    const user = userEvent.setup();
    renderPalette({ locale: 'fr' });

    await user.type(field('Chercher un outil'), 'tampon');

    const option = screen.getByRole('option', { name: /Tamponner un PDF/ });
    expect(option).toHaveTextContent('bientôt');
    expect(screen.getByRole('listbox', { name: 'Outils' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('1 outil');
  });
});
