import { useSyncExternalStore } from 'react';

/** Where the site's sidebar replaces the bottom bar (D-049, D-062): the category bar shows. */
const COMPUTER = '(min-width: 900px)';

function query(): MediaQueryList | undefined {
  return typeof window.matchMedia === 'function' ? window.matchMedia(COMPUTER) : undefined;
}

function subscribe(listener: () => void): () => void {
  const list = query();
  list?.addEventListener('change', listener);
  return () => {
    list?.removeEventListener('change', listener);
  };
}

/** Whether the page has the computer layout; true where the browser cannot tell. */
export function useComputerLayout(): boolean {
  return useSyncExternalStore(subscribe, () => query()?.matches ?? true);
}
