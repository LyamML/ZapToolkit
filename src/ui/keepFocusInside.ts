/** What Tab can reach inside a modal window. */
const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select, textarea';

/**
 * Tab from the last control goes back to the first, Shift Tab from the first to the last.
 * A modal dialog makes the page inert, but Chrome still lets Tab leave for its own toolbar.
 * Meant as the `keydown` listener of a `<dialog>`.
 */
export function keepFocusInside(this: HTMLElement, event: KeyboardEvent): void {
  if (event.key !== 'Tab') {
    return;
  }
  const controls = this.querySelectorAll<HTMLElement>(FOCUSABLE);
  const first = controls[0];
  const last = controls[controls.length - 1];
  if (first === undefined || last === undefined) {
    return;
  }
  const edge = event.shiftKey ? first : last;
  if (document.activeElement === edge) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
}
