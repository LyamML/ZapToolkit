import type { Catalog } from '../catalog/Catalog';
import { dayLabel } from '../favorites/dayLabel';
import { RecentFileList } from '../home/PersonalPanels';
import { ToolCard } from '../home/ToolCard';
import { useLocale } from '../i18n/LocaleContext';
import { defineMessages, useMessages } from '../i18n/translations';
import type { LocalHistory } from '../local/LocalHistory';
import { useStore } from '../local/useStore';
import { Link } from '../router/Link';
import { SETTINGS_PATH } from '../shell/paths';

const messages = defineMessages({
  en: {
    title: 'Recent',
    files: 'Files',
    filesOff: 'Zap does not keep your recent files.',
    changeSetting: 'Change this setting',
    noFiles: 'No files yet.',
    tools: 'Tools',
    toolsOff: 'Zap does not keep your recent tools.',
    noTools: 'No tools yet.',
    note: 'Only the names and the tools are kept, in this browser. Never the files.',
  },
  fr: {
    title: 'Récents',
    files: 'Fichiers',
    filesOff: 'Zap ne garde pas tes fichiers récents.',
    changeSetting: 'Changer ce réglage',
    noFiles: 'Aucun fichier pour l’instant.',
    tools: 'Outils',
    toolsOff: 'Zap ne garde pas tes outils récents.',
    noTools: 'Aucun outil pour l’instant.',
    note: 'Seuls les noms et les outils sont gardés, dans ce navigateur. Jamais les fichiers.',
  },
});

/** Recent: the last files and tools, each list when its setting is on (D-036). */
export function RecentsPage({
  catalog,
  history,
}: {
  readonly catalog: Catalog;
  readonly history: LocalHistory;
}): React.JSX.Element {
  const t = useMessages(messages);
  const locale = useLocale();
  const settings = useStore(history, () => history.settings());
  const files = useStore(history.files, () => history.files.list());
  const tools = useStore(history.tools, () => history.tools.list());
  const now = new Date();

  return (
    <div className="page page-narrow">
      <h1 className="display-title page-title">{t.title}</h1>
      <section className="panel" aria-labelledby="recent-files">
        <h2 id="recent-files" className="display-title panel-title">
          {t.files}
        </h2>
        {!settings.recentFiles ? (
          <p className="panel-empty">
            {t.filesOff} <Link to={SETTINGS_PATH}>{t.changeSetting}</Link>
          </p>
        ) : files.length === 0 ? (
          <p className="panel-empty">{t.noFiles}</p>
        ) : (
          <RecentFileList catalog={catalog} files={files} now={now} />
        )}
      </section>
      <section className="panel" aria-labelledby="recent-tools">
        <h2 id="recent-tools" className="display-title panel-title">
          {t.tools}
        </h2>
        {!settings.recentTools ? (
          <p className="panel-empty">
            {t.toolsOff} <Link to={SETTINGS_PATH}>{t.changeSetting}</Link>
          </p>
        ) : tools.length === 0 ? (
          <p className="panel-empty">{t.noTools}</p>
        ) : (
          <ul className="row-list">
            {tools.flatMap(({ tool, date }) => {
              const entry = catalog.findTool(tool);
              return entry === undefined
                ? []
                : [
                    <li key={tool}>
                      <ToolCard entry={entry} className="favorite-row" iconSize="small">
                        <strong className="tool-card-name">{entry.tool.name[locale]}</strong>
                        <span className="row-date">{dayLabel(date, now, locale)}</span>
                      </ToolCard>
                    </li>,
                  ];
            })}
          </ul>
        )}
      </section>
      <p className="panel-note">{t.note}</p>
    </div>
  );
}
