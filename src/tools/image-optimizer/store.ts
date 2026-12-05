import { useCallback, useSyncExternalStore } from 'react';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const IMAGE_OPTIMIZER_ID = 'image-optimizer';

/** A session the page reads with `useSyncExternalStore`. */
export interface Store<T> {
  subscribe(listener: () => void): () => void;
  getState(): T;
}

/** The current state of a session; the component renders again when it changes. */
export function useStore<T>(store: Store<T>): T {
  const subscribe = useCallback((listener: () => void) => store.subscribe(listener), [store]);
  return useSyncExternalStore(subscribe, () => store.getState());
}
