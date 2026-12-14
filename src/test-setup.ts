import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';
import { vi } from 'vitest';

import { timeLimit } from './test-timing';

// findBy…, waitFor and vi.waitFor give up after 1 s by default: on a busy machine, or with the
// whole suite run in parallel by the pre-commit hook, a render takes longer than that and
// correct code fails. They get the margin of the timed tests (src/test-timing.ts).
configure({ asyncUtilTimeout: timeLimit(1000) });
const waitFor = vi.waitFor.bind(vi);
vi.waitFor = (callback, options) =>
  waitFor(
    callback,
    typeof options === 'number' ? options : { timeout: timeLimit(1000), ...options },
  );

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

// Node 26 (the project's version, `.nvmrc`) has Temporal, older ones do not: there the
// polyfill the browsers without it load stands in, the same one (D-069).
if (!('Temporal' in globalThis)) {
  const { Temporal } = await import('temporal-polyfill/implementation');
  Object.assign(globalThis, { Temporal });
}
