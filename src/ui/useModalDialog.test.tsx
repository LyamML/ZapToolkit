import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import { useModalDialog } from './useModalDialog';

function Window({ onClose }: { readonly onClose: () => void }): React.JSX.Element {
  const dialog = useModalDialog({ open: true, onClose });
  return (
    <dialog ref={dialog} aria-label="Window">
      <button type="button">First</button>
      <button type="button">Last</button>
    </dialog>
  );
}

/** A page with an opener, a spare button, and the window while open. */
function Page({ useSpare = false }: { readonly useSpare?: boolean }): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const [spare, setSpare] = useState<HTMLButtonElement | null>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
      >
        Open
      </button>
      <button ref={setSpare} type="button">
        Spare
      </button>
      <Modal
        open={open}
        onClose={() => {
          setOpen(false);
        }}
        returnFocusTo={useSpare ? spare : undefined}
      />
    </>
  );
}

function Modal({
  open,
  onClose,
  returnFocusTo,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly returnFocusTo: HTMLElement | null | undefined;
}): React.JSX.Element | null {
  const dialog = useModalDialog({ open, onClose, returnFocusTo });
  if (!open) {
    return null;
  }
  return (
    <dialog ref={dialog} aria-label="Window">
      <button type="button">First</button>
      <button
        type="button"
        onClick={() => {
          window.history.pushState(null, '', '/elsewhere');
          onClose();
        }}
      >
        Leave
      </button>
    </dialog>
  );
}

describe('useModalDialog', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('opens as a modal window, focus on its first control', () => {
    render(<Window onClose={() => undefined} />);

    const dialog = screen.getByRole('dialog', { name: 'Window' });
    expect(dialog).toHaveAttribute('open');
    expect(screen.getByRole('button', { name: 'First' })).toHaveFocus();
  });

  it('keeps Tab inside', async () => {
    const user = userEvent.setup();
    render(<Window onClose={() => undefined} />);

    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Last' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'First' })).toHaveFocus();
  });

  it('closes on Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Window onClose={onClose} />);

    await user.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('closes on a click outside its box, not on one in its padding', () => {
    const onClose = vi.fn();
    render(<Window onClose={onClose} />);
    const dialog = screen.getByRole('dialog');
    dialog.getBoundingClientRect = () => new DOMRect(0, 400, 375, 400);

    fireEvent.click(dialog, { clientX: 8, clientY: 410 });
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(dialog, { clientX: 100, clientY: 200 });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('gives the focus back to the opener once closed', async () => {
    const user = userEvent.setup();
    render(<Page />);
    const opener = screen.getByRole('button', { name: 'Open' });

    await user.click(opener);
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('gives it to the element named instead, when there is one', async () => {
    const user = userEvent.setup();
    render(<Page useSpare />);

    await user.click(screen.getByRole('button', { name: 'Open' }));
    await user.keyboard('{Escape}');

    expect(screen.getByRole('button', { name: 'Spare' })).toHaveFocus();
  });

  it('leaves the focus alone when the page changed meanwhile', async () => {
    const user = userEvent.setup();
    render(<Page />);
    const opener = screen.getByRole('button', { name: 'Open' });

    await user.click(opener);
    await user.click(screen.getByRole('button', { name: 'Leave' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).not.toHaveFocus();
  });
});
