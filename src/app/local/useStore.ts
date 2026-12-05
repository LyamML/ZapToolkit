import { useCallback, useSyncExternalStore } from 'react';

interface Watchable {
  subscribe(listener: () => void): () => void;
}

/**
 * Reads a value from a store of this browser and renders again when it changes.
 * `read` must return the same object until the store changes (the stores do).
 */
export function useStore<T>(store: Watchable, read: () => T): T {
  const subscribe = useCallback((listener: () => void) => store.subscribe(listener), [store]);
  return useSyncExternalStore(subscribe, read);
}
