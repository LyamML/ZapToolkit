import { useEffect, useRef, type RefObject } from 'react';

import { keepFocusInside } from './keepFocusInside';

interface ModalDialogOptions {
  readonly open: boolean;
  /** Escape, or a click on the backdrop: the parent closes the window. */
  readonly onClose: () => void;
  /** Where the focus goes back on close; by default, what had it before the opening. */
  readonly returnFocusTo?: HTMLElement | null | undefined;
}

/**
 * Runs a `<dialog>` as a modal window: opens it with `showModal()` (the page behind turns
 * inert), keeps Tab inside, closes on Escape or on a click outside its box, and gives the
 * focus back once it is gone, unless the page changed meanwhile: the new page takes it.
 * The dialog is rendered only while `open`, or kept in the page: it is closed when `open` ends.
 */
export function useModalDialog({
  open,
  onClose,
  returnFocusTo,
}: ModalDialogOptions): RefObject<HTMLDialogElement | null> {
  const dialog = useRef<HTMLDialogElement>(null);
  const before = useRef<{ focus: Element | null; path: string } | null>(null);
  const onCloseRef = useRef(onClose);
  const returnRef = useRef(returnFocusTo);

  useEffect(() => {
    onCloseRef.current = onClose;
    returnRef.current = returnFocusTo;
  });

  useEffect(() => {
    const element = dialog.current;
    if (!open || element === null) {
      return undefined;
    }
    before.current = {
      focus: returnRef.current ?? document.activeElement,
      path: window.location.pathname,
    };
    if (!element.open) {
      element.showModal();
      // Browsers focus the first control on their own; jsdom does not.
      element.querySelector<HTMLElement>('input, button, a[href]')?.focus();
    }

    // A click outside the box lands on the backdrop. Coordinates, not the target: the
    // dialog itself is the target of a click in its padding too.
    function handleClick(event: MouseEvent): void {
      const box = element?.getBoundingClientRect();
      if (event.target !== element || box === undefined) {
        return;
      }
      const inside =
        event.clientX >= box.left &&
        event.clientX <= box.right &&
        event.clientY >= box.top &&
        event.clientY <= box.bottom;
      if (!inside) {
        onCloseRef.current();
      }
    }
    // Some browsers (and jsdom) do not turn Escape into `cancel` every time.
    function handleKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
      }
    }
    function handleCancel(event: Event): void {
      event.preventDefault();
      onCloseRef.current();
    }
    element.addEventListener('click', handleClick);
    element.addEventListener('keydown', keepFocusInside);
    element.addEventListener('keydown', handleKey);
    element.addEventListener('cancel', handleCancel);
    return () => {
      element.removeEventListener('click', handleClick);
      element.removeEventListener('keydown', keepFocusInside);
      element.removeEventListener('keydown', handleKey);
      element.removeEventListener('cancel', handleCancel);
      // A window kept in the page (not rendered only while open) closes with `open`.
      if (element.open) {
        element.close();
      }
    };
  }, [open]);

  // Once closed (and gone from the page, which stops being inert), give the focus back.
  useEffect(() => {
    if (open || before.current === null) {
      return;
    }
    const { focus, path } = before.current;
    before.current = null;
    if (path === window.location.pathname && focus instanceof HTMLElement && focus.isConnected) {
      focus.focus();
    }
  }, [open]);

  return dialog;
}
