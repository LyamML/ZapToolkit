import { useSyncExternalStore } from 'react';

/** Below this width a tool stacks: its work on top, its settings in a drawer. */
const NARROW = '(max-width: 719px)';

function narrowQuery(): MediaQueryList | undefined {
  return typeof window.matchMedia === 'function' ? window.matchMedia(NARROW) : undefined;
}

function subscribe(listener: () => void): () => void {
  const query = narrowQuery();
  query?.addEventListener('change', listener);
  return () => {
    query?.removeEventListener('change', listener);
  };
}

/** Whether the screen is a phone's; false where the browser cannot tell. */
export function useNarrow(): boolean {
  return useSyncExternalStore(subscribe, () => narrowQuery()?.matches ?? false);
}
