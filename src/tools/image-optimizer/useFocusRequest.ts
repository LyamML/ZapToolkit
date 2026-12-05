import { useCallback, useEffect, useRef, type RefObject } from 'react';

/** Where the focus goes after an action that changes the screen (spec § 6). */
export type FocusTarget =
  /** The divider of the comparison, or the comparison itself before a result. */
  | { readonly kind: 'compare' }
  /** The first button of a line of the list. */
  | { readonly kind: 'row'; readonly id: number }
  /** "Add", or the file picker of the empty screen. */
  | { readonly kind: 'add' }
  /** The main button: Optimize, Download. */
  | { readonly kind: 'main' };

function find(root: HTMLElement, target: FocusTarget): HTMLElement | null {
  switch (target.kind) {
    case 'compare':
      return (
        root.querySelector<HTMLElement>('.img-compare-handle') ??
        root.querySelector<HTMLElement>('[data-focus="compare"]')
      );
    case 'row':
      return (
        root
          .querySelector(`[data-row="${String(target.id)}"]`)
          ?.querySelector<HTMLElement>('button') ?? null
      );
    case 'add':
      return root.querySelector<HTMLElement>('[data-focus="add"]');
    case 'main':
      return root.querySelector<HTMLElement>('[data-focus="main"]');
  }
}

/**
 * Asks for the focus to move once the screen has changed: the request is kept until the next
 * render, then given to its target, or to "Add" when the target is gone, and forgotten.
 */
export function useFocusRequest(
  root: RefObject<HTMLElement | null>,
): (target: FocusTarget) => void {
  const pending = useRef<FocusTarget | undefined>(undefined);
  useEffect(() => {
    const target = pending.current;
    const element = root.current;
    if (target === undefined || element === null) {
      return;
    }
    pending.current = undefined;
    (find(element, target) ?? find(element, { kind: 'add' }))?.focus();
  });
  return useCallback((target: FocusTarget) => {
    pending.current = target;
  }, []);
}
