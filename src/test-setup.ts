import '@testing-library/jest-dom/vitest';

// jsdom does not implement scrolling; the router scrolls to the top after each navigation.
if (typeof window !== 'undefined') {
  window.scrollTo = (): void => undefined;
  // The search palette keeps its active option in view.
  Element.prototype.scrollIntoView = (): void => undefined;
}

// jsdom has <dialog> but not its modal methods: enough of them for the search palette.
if (typeof HTMLDialogElement !== 'undefined' && !('showModal' in HTMLDialogElement.prototype)) {
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement): void {
      this.setAttribute('open', '');
    },
    close(this: HTMLDialogElement): void {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    },
  });
}
