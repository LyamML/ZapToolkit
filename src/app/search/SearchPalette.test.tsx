import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Catalog } from '../catalog/Catalog';
import { pdfCategory } from '../catalog/testing';
import { SearchPalette } from './SearchPalette';

const catalog = new Catalog([pdfCategory()]);

function renderPalette(options: { open?: boolean; initialQuery?: string } = {}): {
  onClose: ReturnType<typeof vi.fn>;
  onOpenTool: ReturnType<typeof vi.fn>;
} {
  const onClose = vi.fn();
  const onOpenTool = vi.fn();
  render(
    <SearchPalette
      catalog={catalog}
      open={options.open ?? true}
      initialQuery={options.initialQuery ?? ''}
      onClose={onClose}
      onOpenTool={onOpenTool}
    />,
  );
  return { onClose, onOpenTool };
}

function field(): HTMLElement {
  return screen.getByRole('combobox', { name: 'Chercher un outil' });
}

describe('SearchPalette', () => {
  it('is a modal dialog with the search field focused', () => {
    renderPalette();

    const dialog = screen.getByRole('dialog', { name: 'Chercher un outil' });
    expect(dialog).toHaveAttribute('open');
    expect(field()).toHaveFocus();
  });

  it('keeps the focus inside with Tab and Shift Tab', async () => {
    const user = userEvent.setup();
    renderPalette();
    const close = screen.getByRole('button', { name: 'Fermer (Échap)' });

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
    expect(screen.getByRole('option', { name: /Signer un PDF/ })).toBeInTheDocument();
  });

  it('lists the matching tools, with their family, in a listbox tied to the field', async () => {
    const user = userEvent.setup();
    renderPalette();

    await user.type(field(), 'pdf');

    const list = screen.getByRole('listbox', { name: 'Outils' });
    expect(field()).toHaveAttribute('aria-controls', list.id);
    expect(field()).toHaveAttribute('aria-expanded', 'true');
    expect(within(list).getAllByRole('option')).toHaveLength(4);
    expect(within(list).getAllByRole('option')[0]).toHaveTextContent('Réorganiser PDF');
    expect(within(list).getAllByRole('option')[0]).toHaveTextContent('PDF');
    expect(screen.getByRole('status')).toHaveTextContent('4 outils');
  });

  it('marks the tools not built yet as coming soon and unavailable', async () => {
    const user = userEvent.setup();
    renderPalette();

    await user.type(field(), 'tampon');

    const option = screen.getByRole('option', { name: /Tamponner un PDF/ });
    expect(option).toHaveAttribute('aria-disabled', 'true');
    expect(option).toHaveTextContent('bientôt');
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

    await user.type(field(), 'réorganiser{Enter}');

    expect(onOpenTool).toHaveBeenCalledWith('/pdf/organiser');
  });

  it('does not open a tool that is not built yet', async () => {
    const user = userEvent.setup();
    const { onOpenTool } = renderPalette();

    await user.type(field(), 'signer{Enter}');
    await user.click(screen.getByRole('option', { name: /Signer un PDF/ }));

    expect(onOpenTool).not.toHaveBeenCalled();
  });

  it('opens a tool on click', async () => {
    const user = userEvent.setup();
    const { onOpenTool } = renderPalette();

    await user.type(field(), 'pdf');
    await user.click(screen.getByRole('option', { name: /Réorganiser PDF/ }));

    expect(onOpenTool).toHaveBeenCalledWith('/pdf/organiser');
  });

  it('says so when nothing matches', async () => {
    const user = userEvent.setup();
    renderPalette();

    await user.type(field(), 'xyz');

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(field()).toHaveAttribute('aria-expanded', 'false');
    expect(field()).not.toHaveAttribute('aria-activedescendant');
    expect(screen.getByRole('status')).toHaveTextContent('Aucun outil ne correspond à « xyz ».');
  });

  it('closes with Escape or its close button', async () => {
    const user = userEvent.setup();
    const { onClose } = renderPalette();

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Fermer (Échap)' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('closes when clicking outside its box', async () => {
    const user = userEvent.setup();
    const { onClose } = renderPalette();

    await user.click(screen.getByRole('dialog'));

    expect(onClose).toHaveBeenCalled();
  });
});
