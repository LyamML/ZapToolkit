import { useCallback, useSyncExternalStore } from 'react';

import type { Catalog } from '../catalog/Catalog';
import type { FavoritesStore } from '../favorites/FavoritesStore';
import { FavoritesPanel, type FavoriteItem } from './FavoritesPanel';
import { HeroDrop } from './HeroDrop';
import { ToolCatalog } from './ToolCatalog';

interface HomePageProps {
  readonly catalog: Catalog;
  readonly favorites: FavoritesStore;
  /** What the header search field holds: it filters the tool tiles. */
  readonly query: string;
  /** Family shown in full (`?famille=`), or null. */
  readonly family: string | null;
  readonly onFiles: (files: File[]) => string | undefined;
}

/** The home page (D-031): drop zone, favourites, then every tool by family. */
export function HomePage({
  catalog,
  favorites,
  query,
  family,
  onFiles,
}: HomePageProps): React.JSX.Element {
  const subscribe = useCallback(
    (listener: () => void) => favorites.subscribe(listener),
    [favorites],
  );
  const saved = useSyncExternalStore(subscribe, () => favorites.list());
  const items: FavoriteItem[] = saved.flatMap((favorite) => {
    const entry = catalog.findTool(favorite.tool);
    return entry === undefined ? [] : [{ entry, date: favorite.date }];
  });

  return (
    <div className="home-page">
      <div className="home-top">
        <div className="home-drop">
          <h1 className="display-title home-title">Qu’est-ce qu’on fait de ce fichier ?</h1>
          <HeroDrop onFiles={onFiles} />
        </div>
        <FavoritesPanel
          items={items}
          now={new Date()}
          onRemove={(tool) => {
            favorites.remove(tool);
          }}
        />
      </div>
      <ToolCatalog catalog={catalog} query={query} family={family} />
    </div>
  );
}
