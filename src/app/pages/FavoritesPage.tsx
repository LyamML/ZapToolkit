import { useState } from 'react';

import { Icon } from '../../ui/icons';
import type { Catalog } from '../catalog/Catalog';
import { dayLabel } from '../favorites/dayLabel';
import type { FavoritesStore } from '../favorites/FavoritesStore';
import { noFavoritesText } from '../favorites/emptyText';
import { useFavoriteEntries } from '../favorites/useFavoriteEntries';
import { ToolCard } from '../home/ToolCard';
import { useLocale } from '../i18n/LocaleContext';
import { defineMessages, useMessages } from '../i18n/translations';

const messages = defineMessages({
  en: {
    title: 'Your favorites',
    done: 'Done',
    edit: 'Edit',
    remove: (tool: string) => `Remove ${tool} from favorites`,
    kept: 'Kept in this browser.',
  },
  fr: {
    title: 'Tes favoris',
    done: 'Terminé',
    edit: 'Modifier',
    remove: (tool: string) => `Retirer ${tool} des favoris`,
    kept: 'Gardés dans ce navigateur.',
  },
});

/** Favorites: every favourite tool with the day it was last used, and a way to remove it. */
export function FavoritesPage({
  catalog,
  favorites,
}: {
  readonly catalog: Catalog;
  readonly favorites: FavoritesStore;
}): React.JSX.Element {
  const t = useMessages(messages);
  const locale = useLocale();
  const items = useFavoriteEntries(catalog, favorites);
  const [editing, setEditing] = useState(false);
  const isEditing = editing && items.length > 0;
  const now = new Date();

  return (
    <div className="page page-narrow">
      <div className="page-head">
        <h1 className="display-title page-title">{t.title}</h1>
        {items.length > 0 && (
          <button
            type="button"
            className="btn btn-ghost btn-small"
            aria-pressed={isEditing}
            onClick={() => {
              setEditing(!isEditing);
            }}
          >
            {isEditing ? t.done : t.edit}
          </button>
        )}
      </div>
      {items.length === 0 ? (
        <p className="panel-empty">{noFavoritesText[locale]}</p>
      ) : (
        <ul className="row-list panel">
          {items.map(({ entry, date }) => (
            <li key={entry.tool.id} className="favorites-item">
              <ToolCard entry={entry} className="favorite-row" iconSize="small">
                <strong className="tool-card-name">{entry.tool.name[locale]}</strong>
                {!isEditing && <span className="row-date">{dayLabel(date, now, locale)}</span>}
              </ToolCard>
              {isEditing && (
                <button
                  type="button"
                  className="icon-button"
                  aria-label={t.remove(entry.tool.name[locale])}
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
      <p className="panel-note">{t.kept}</p>
    </div>
  );
}
