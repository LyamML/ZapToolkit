import { useState, type ReactNode } from 'react';

import { Icon } from '../../ui/icons';
import { Catalog, type CatalogEntry } from '../catalog/Catalog';
import { dayLabel } from '../favorites/dayLabel';
import { Link } from '../router/Link';
import { ToolIcon } from './ToolIcon';

export interface FavoriteItem {
  readonly entry: CatalogEntry;
  readonly date: Date;
}

interface FavoritesPanelProps {
  readonly items: readonly FavoriteItem[];
  readonly now: Date;
  readonly onRemove: (toolId: string) => void;
}

/** A link to the tool, or a plain row while the tool is not built yet. */
function FavoriteRow({
  entry,
  children,
}: {
  readonly entry: CatalogEntry;
  readonly children: ReactNode;
}): React.JSX.Element {
  const { tool } = entry;
  return Catalog.isAvailable(tool) ? (
    <Link to={tool.path} className="favorite">
      {children}
    </Link>
  ) : (
    <div className="favorite">{children}</div>
  );
}

/** "Tes favoris": the user's favourite tools with the day each was last used. */
export function FavoritesPanel({ items, now, onRemove }: FavoritesPanelProps): React.JSX.Element {
  const [editing, setEditing] = useState(false);
  const isEditing = editing && items.length > 0;

  return (
    <aside id="favoris" className="favorites" aria-labelledby="favoris-titre">
      <div className="favorites-head">
        <h2 id="favoris-titre" className="display-title favorites-title">
          Tes favoris
        </h2>
        {items.length > 0 && (
          <button
            type="button"
            className="favorites-edit"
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
        <p className="favorites-empty">Aucun favori pour l’instant.</p>
      ) : (
        <>
          <ul className="favorites-list">
            {items.map(({ entry, date }) => (
              <li key={entry.tool.id} className="favorites-item">
                <FavoriteRow entry={entry}>
                  <ToolIcon icon={entry.tool.icon} tint={entry.category.tint} />
                  <span className="favorite-name">
                    <strong>{entry.tool.name}</strong>
                  </span>
                  {!isEditing && <span className="favorite-date">{dayLabel(date, now)}</span>}
                </FavoriteRow>
                {isEditing && (
                  <button
                    type="button"
                    className="favorite-remove"
                    aria-label={`Retirer ${entry.tool.name} des favoris`}
                    onClick={() => {
                      onRemove(entry.tool.id);
                    }}
                  >
                    <Icon name="close" size={18} />
                  </button>
                )}
              </li>
            ))}
          </ul>
          <p className="favorites-note">Gardés dans ce navigateur.</p>
        </>
      )}
    </aside>
  );
}
