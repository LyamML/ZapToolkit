import { Icon } from '../../ui/icons';
import type { Catalog } from '../catalog/Catalog';
import { dayLabel } from '../favorites/dayLabel';
import type { FavoritesStore } from '../favorites/FavoritesStore';
import { useFavoriteEntries } from '../favorites/useFavoriteEntries';
import type { LocalHistory } from '../local/LocalHistory';
import type { RecentFile } from '../local/RecentList';
import { useStore } from '../local/useStore';
import { Link } from '../router/Link';
import { FAVORITES_PATH, RECENTS_PATH } from '../shell/paths';
import { ToolCard } from './ToolCard';

/** How many favourites the home page shows before "Les N →". */
const FAVORITES_SHOWN = 5;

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
                <span>{entry.tool.name}</span>
              </span>
              <span className="row-date">{dayLabel(file.date, now)}</span>
            </ToolCard>
          </li>,
        ];
      })}
    </ul>
  );
}

/** "Fichiers récents" on the home page, when the setting is on (D-036). */
export function RecentFilesPanel({
  catalog,
  history,
  now,
}: {
  readonly catalog: Catalog;
  readonly history: LocalHistory;
  readonly now: Date;
}): React.JSX.Element {
  const files = useStore(history.files, () => history.files.list());
  return (
    <section className="panel" aria-labelledby="fichiers-recents">
      <div className="panel-head">
        <h2 id="fichiers-recents" className="display-title panel-title">
          Fichiers récents
        </h2>
        {files.length > 0 && <Link to={RECENTS_PATH}>Tout voir →</Link>}
      </div>
      {files.length === 0 ? (
        <p className="panel-empty">Les fichiers que tu déposes sur cette page apparaîtront ici.</p>
      ) : (
        <RecentFileList catalog={catalog} files={files.slice(0, 4)} now={now} />
      )}
    </section>
  );
}

/** "Tes favoris" on the home page: the last few, then a link to all of them. */
export function FavoritesSummary({
  catalog,
  favorites,
}: {
  readonly catalog: Catalog;
  readonly favorites: FavoritesStore;
}): React.JSX.Element {
  const items = useFavoriteEntries(catalog, favorites);
  return (
    <section className="panel" aria-labelledby="tes-favoris">
      <div className="panel-head">
        <h2 id="tes-favoris" className="display-title panel-title">
          Tes favoris
        </h2>
        {items.length > 0 && <Link to={FAVORITES_PATH}>Les {items.length} →</Link>}
      </div>
      {items.length === 0 ? (
        <p className="panel-empty">
          Aucun favori pour l’instant. L’étoile d’un outil l’ajoute ici.
        </p>
      ) : (
        <ul className="row-list">
          {items.slice(0, FAVORITES_SHOWN).map(({ entry }) => (
            <li key={entry.tool.id}>
              <ToolCard entry={entry} className="favorite-row" iconSize="small">
                <strong className="tool-card-name">{entry.tool.name}</strong>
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
