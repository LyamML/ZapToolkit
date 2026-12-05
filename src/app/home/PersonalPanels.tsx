import { Icon } from '../../ui/icons';
import type { Catalog } from '../catalog/Catalog';
import { dayLabel } from '../favorites/dayLabel';
import type { FavoritesStore } from '../favorites/FavoritesStore';
import { noFavoritesText } from '../favorites/emptyText';
import { useFavoriteEntries } from '../favorites/useFavoriteEntries';
import { useLocale } from '../i18n/LocaleContext';
import { defineMessages, useMessages } from '../i18n/translations';
import type { LocalHistory } from '../local/LocalHistory';
import type { RecentFile } from '../local/RecentList';
import { useStore } from '../local/useStore';
import { Link } from '../router/Link';
import { FAVORITES_PATH, RECENTS_PATH } from '../shell/paths';
import { ToolCard } from './ToolCard';

/** How many favourites the home page shows before "All N →". */
const FAVORITES_SHOWN = 5;

const messages = defineMessages({
  en: {
    recentFiles: 'Recent files',
    seeAll: 'See all →',
    noFiles: 'The files you drop on this page will show up here.',
    yourFavorites: 'Your favorites',
    allFavorites: (count: number) => `All ${String(count)} →`,
  },
  fr: {
    recentFiles: 'Fichiers récents',
    seeAll: 'Tout voir →',
    noFiles: 'Les fichiers que tu déposes sur cette page apparaîtront ici.',
    yourFavorites: 'Tes favoris',
    allFavorites: (count: number) => `Les ${String(count)} →`,
  },
});

/** One recent file: the tool it went to, its name and the day. */
export function RecentFileList({
  catalog,
  files,
  now,
}: {
  readonly catalog: Catalog;
  readonly files: readonly RecentFile[];
  readonly now: Date;
}): React.JSX.Element {
  const locale = useLocale();
  return (
    <ul className="row-list">
      {files.flatMap((file) => {
        const entry = catalog.findTool(file.tool);
        if (entry === undefined) {
          return [];
        }
        return [
          <li key={`${file.tool}/${file.name}`}>
            <ToolCard entry={entry} className="file-row" iconSize="regular">
              <span className="tool-card-text">
                <strong className="file-row-name">{file.name}</strong>
                <span>{entry.tool.name[locale]}</span>
              </span>
              <span className="row-date">{dayLabel(file.date, now, locale)}</span>
            </ToolCard>
          </li>,
        ];
      })}
    </ul>
  );
}

/** "Recent files" on the home page, when the setting is on (D-036). */
export function RecentFilesPanel({
  catalog,
  history,
  now,
}: {
  readonly catalog: Catalog;
  readonly history: LocalHistory;
  readonly now: Date;
}): React.JSX.Element {
  const t = useMessages(messages);
  const files = useStore(history.files, () => history.files.list());
  return (
    <section className="panel" aria-labelledby="recent-files">
      <div className="panel-head">
        <h2 id="recent-files" className="display-title panel-title">
          {t.recentFiles}
        </h2>
        {files.length > 0 && <Link to={RECENTS_PATH}>{t.seeAll}</Link>}
      </div>
      {files.length === 0 ? (
        <p className="panel-empty">{t.noFiles}</p>
      ) : (
        <RecentFileList catalog={catalog} files={files.slice(0, 4)} now={now} />
      )}
    </section>
  );
}

/** "Your favorites" on the home page: the last few, then a link to all of them. */
export function FavoritesSummary({
  catalog,
  favorites,
}: {
  readonly catalog: Catalog;
  readonly favorites: FavoritesStore;
}): React.JSX.Element {
  const t = useMessages(messages);
  const locale = useLocale();
  const items = useFavoriteEntries(catalog, favorites);
  return (
    <section className="panel" aria-labelledby="your-favorites">
      <div className="panel-head">
        <h2 id="your-favorites" className="display-title panel-title">
          {t.yourFavorites}
        </h2>
        {items.length > 0 && <Link to={FAVORITES_PATH}>{t.allFavorites(items.length)}</Link>}
      </div>
      {items.length === 0 ? (
        <p className="panel-empty">{noFavoritesText[locale]}</p>
      ) : (
        <ul className="row-list">
          {items.slice(0, FAVORITES_SHOWN).map(({ entry }) => (
            <li key={entry.tool.id}>
              <ToolCard entry={entry} className="favorite-row" iconSize="small">
                <strong className="tool-card-name">{entry.tool.name[locale]}</strong>
                <span className="favorite-star">
                  <Icon name="star" size={16} />
                </span>
              </ToolCard>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
