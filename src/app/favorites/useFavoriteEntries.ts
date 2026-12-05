import type { Catalog, CatalogEntry } from '../catalog/Catalog';
import { useStore } from '../local/useStore';
import type { FavoritesStore } from './FavoritesStore';

export interface DatedEntry {
  readonly entry: CatalogEntry;
  readonly date: Date;
}

/** The favourites whose tool the catalogue knows, newest first. */
export function useFavoriteEntries(catalog: Catalog, favorites: FavoritesStore): DatedEntry[] {
  const saved = useStore(favorites, () => favorites.list());
  return saved.flatMap((favorite) => {
    const entry = catalog.findTool(favorite.tool);
    return entry === undefined ? [] : [{ entry, date: favorite.date }];
  });
}
