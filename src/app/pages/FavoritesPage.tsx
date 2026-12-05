import { useState } from 'react';

import { Icon } from '../../ui/icons';
import type { Catalog } from '../catalog/Catalog';
import { dayLabel } from '../favorites/dayLabel';
import type { FavoritesStore } from '../favorites/FavoritesStore';
import { useFavoriteEntries } from '../favorites/useFavoriteEntries';
import { ToolCard } from '../home/ToolCard';

/** Favoris: every favourite tool with the day it was last used, and a way to remove it. */
export function FavoritesPage({
  catalog,
  favorites,
}: {
  readonly catalog: Catalog;
  readonly favorites: FavoritesStore;
}): React.JSX.Element {
  const items = useFavoriteEntries(catalog, favorites);
  const [editing, setEditing] = useState(false);
  const isEditing = editing && items.length > 0;
  const now = new Date();

  return (
    <div className="page page-narrow">
      <div className="page-head">
        <h1 className="display-title page-title">Tes favoris</h1>
        {items.length > 0 && (
          <button
            type="button"
            className="btn btn-ghost btn-small"
            aria-pressed={isEditing}
            onClick={() => {
              setEditing(!isEditing);
            }}
          >
            {isEditing ? 'Terminé' : 'Modifier'}
          </button>
        )}
      </div>
      {items.length === 0 ? (
        <p className="panel-empty">
          Aucun favori pour l’instant. L’étoile d’un outil l’ajoute ici.
        </p>
      ) : (
        <ul className="row-list panel">
          {items.map(({ entry, date }) => (
            <li key={entry.tool.id} className="favorites-item">
              <ToolCard entry={entry} className="favorite-row" iconSize="small">
                <strong className="tool-card-name">{entry.tool.name}</strong>
                {!isEditing && <span className="row-date">{dayLabel(date, now)}</span>}
              </ToolCard>
              {isEditing && (
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Retirer ${entry.tool.name} des favoris`}
                  onClick={() => {
                    favorites.remove(entry.tool.id);
                  }}
                >
                  <Icon name="close" size={18} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="panel-note">Gardés dans ce navigateur.</p>
    </div>
  );
}
