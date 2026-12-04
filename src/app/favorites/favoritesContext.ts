import { createContext, useCallback, useContext, useSyncExternalStore } from 'react';

import type { FavoritesStore } from './FavoritesStore';

/** The favourites of this browser, given by the app to every star button. */
export const FavoritesContext = createContext<FavoritesStore | null>(null);

export interface FavoriteState {
  readonly isFavorite: boolean;
  readonly toggle: () => void;
}

/** Whether a tool is a favourite, and a way to add or remove it; null outside the app. */
export function useFavorite(toolId: string): FavoriteState | null {
  const store = useContext(FavoritesContext);
  const subscribe = useCallback(
    (listener: () => void) => store?.subscribe(listener) ?? (() => undefined),
    [store],
  );
  const isFavorite = useSyncExternalStore(subscribe, () => store?.has(toolId) ?? false);
  if (store === null) {
    return null;
  }
  return {
    isFavorite,
    toggle: () => {
      if (store.has(toolId)) {
        store.remove(toolId);
      } else {
        store.add(toolId, new Date());
      }
    },
  };
}
