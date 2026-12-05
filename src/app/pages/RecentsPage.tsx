import type { Catalog } from '../catalog/Catalog';
import { dayLabel } from '../favorites/dayLabel';
import { RecentFileList } from '../home/PersonalPanels';
import { ToolCard } from '../home/ToolCard';
import type { LocalHistory } from '../local/LocalHistory';
import { useStore } from '../local/useStore';
import { Link } from '../router/Link';
import { SETTINGS_PATH } from '../shell/paths';

/** Récents: the last files and tools, each list when its setting is on (D-036). */
export function RecentsPage({
  catalog,
  history,
}: {
  readonly catalog: Catalog;
  readonly history: LocalHistory;
}): React.JSX.Element {
  const settings = useStore(history, () => history.settings());
  const files = useStore(history.files, () => history.files.list());
  const tools = useStore(history.tools, () => history.tools.list());
  const now = new Date();

  return (
    <div className="page page-narrow">
      <h1 className="display-title page-title">Récents</h1>
      <section className="panel" aria-labelledby="recents-fichiers">
        <h2 id="recents-fichiers" className="display-title panel-title">
          Fichiers
        </h2>
        {!settings.recentFiles ? (
          <p className="panel-empty">
            Zap ne garde pas tes fichiers récents.{' '}
            <Link to={SETTINGS_PATH}>Changer ce réglage</Link>
          </p>
        ) : files.length === 0 ? (
          <p className="panel-empty">Aucun fichier pour l’instant.</p>
        ) : (
          <RecentFileList catalog={catalog} files={files} now={now} />
        )}
      </section>
      <section className="panel" aria-labelledby="recents-outils">
        <h2 id="recents-outils" className="display-title panel-title">
          Outils
        </h2>
        {!settings.recentTools ? (
          <p className="panel-empty">
            Zap ne garde pas tes outils récents. <Link to={SETTINGS_PATH}>Changer ce réglage</Link>
          </p>
        ) : tools.length === 0 ? (
          <p className="panel-empty">Aucun outil pour l’instant.</p>
        ) : (
          <ul className="row-list">
            {tools.flatMap(({ tool, date }) => {
              const entry = catalog.findTool(tool);
              return entry === undefined
                ? []
                : [
                    <li key={tool}>
                      <ToolCard entry={entry} className="favorite-row" iconSize="small">
                        <strong className="tool-card-name">{entry.tool.name}</strong>
                        <span className="row-date">{dayLabel(date, now)}</span>
                      </ToolCard>
                    </li>,
                  ];
            })}
          </ul>
        )}
      </section>
      <p className="panel-note">
        Seuls les noms et les outils sont gardés, dans ce navigateur. Jamais les fichiers.
      </p>
    </div>
  );
}
