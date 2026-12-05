import { useId, useState } from 'react';

import type { FavoritesStore } from '../favorites/FavoritesStore';
import { useLocale } from '../i18n/LocaleContext';
import { defineMessages, useMessages } from '../i18n/translations';
import type { HistorySetting, LocalHistory } from '../local/LocalHistory';
import { useStore } from '../local/useStore';
import { Link } from '../router/Link';
import { FAVORITES_PATH, SHORTCUTS_PATH } from '../shell/paths';
import { RELEASE, REPOSITORY, releaseDate } from '../shell/release';

const messages = defineMessages({
  en: {
    title: 'Settings',
    history: 'History',
    recentFiles: 'Recent files',
    recentFilesText: 'Keep the names of the last files opened, to find them on the home page.',
    keepCopies: 'Keep a copy of recent files',
    keepCopiesText:
      'To open a file again without looking for it. The copy stays in this browser. Coming soon.',
    recentTools: 'Recently used tools',
    recentToolsText: 'Keep the last tools opened, to find them in Recent.',
    browserData: 'Data in this browser',
    browserDataIntro: 'Everything Zap keeps is in this browser, nowhere else:',
    favorites: 'Favorites',
    recentToolsShort: 'Recent tools',
    fileCopies: 'File copies',
    none: 'none',
    preferences: 'Preferences',
    preferencesList: 'language, theme, sidebar, settings of this page',
    tools: (count: number) => `${String(count)} ${count === 1 ? 'tool' : 'tools'}`,
    names: (count: number) => `${String(count)} ${count === 1 ? 'name' : 'names'}`,
    confirmGroup: 'Confirm erasing',
    confirmText: 'Erase everything? This cannot be undone.',
    confirmYes: 'Yes, erase everything',
    cancel: 'Cancel',
    erased: 'Everything is erased.',
    erase: 'Erase everything',
    eraseNote: 'You will be asked to confirm first.',
    support: 'Support',
    linkSoon: '[Link to come.]',
    supportZap: 'Support Zap',
    more: 'More',
    suggestTool: 'Suggest a tool',
    about: 'About',
    shortcuts: 'Shortcuts',
    sourceCode: 'Source code',
  },
  fr: {
    title: 'Paramètres',
    history: 'Historique',
    recentFiles: 'Fichiers récents',
    recentFilesText:
      'Garder le nom des derniers fichiers ouverts, pour les retrouver sur l’accueil.',
    keepCopies: 'Garder une copie des fichiers récents',
    keepCopiesText:
      'Pour rouvrir un fichier sans le chercher. La copie reste dans ce navigateur. Bientôt disponible.',
    recentTools: 'Outils récemment utilisés',
    recentToolsText: 'Garder les derniers outils ouverts, pour les retrouver dans Récents.',
    browserData: 'Données de ce navigateur',
    browserDataIntro: 'Tout ce que Zap garde est dans ce navigateur, nulle part ailleurs :',
    favorites: 'Favoris',
    recentToolsShort: 'Outils récents',
    fileCopies: 'Copies de fichiers',
    none: 'aucune',
    preferences: 'Préférences',
    preferencesList: 'langue, thème, barre latérale, réglages de cette page',
    tools: (count: number) => `${String(count)} ${count <= 1 ? 'outil' : 'outils'}`,
    names: (count: number) => `${String(count)} ${count <= 1 ? 'nom' : 'noms'}`,
    confirmGroup: 'Confirmer l’effacement',
    confirmText: 'Tout effacer ? On ne pourra pas revenir en arrière.',
    confirmYes: 'Oui, tout effacer',
    cancel: 'Annuler',
    erased: 'Tout est effacé.',
    erase: 'Tout effacer',
    eraseNote: 'On te demande de confirmer avant.',
    support: 'Soutenir',
    linkSoon: '[Lien à venir.]',
    supportZap: 'Soutenir Zap',
    more: 'Plus',
    suggestTool: 'Proposer un outil',
    about: 'À propos',
    shortcuts: 'Raccourcis',
    sourceCode: 'Code source',
  },
});

/** An on / off setting: a switch with its title and a sentence that says what it does. */
function SettingRow({
  title,
  text,
  on,
  onChange,
  disabled = false,
  indented = false,
}: {
  readonly title: string;
  readonly text: string;
  readonly on: boolean;
  readonly onChange: (on: boolean) => void;
  readonly disabled?: boolean;
  readonly indented?: boolean;
}): React.JSX.Element {
  const titleId = useId();
  const textId = useId();
  return (
    <div className={indented ? 'setting is-indented' : 'setting'}>
      <div className="setting-text">
        <strong id={titleId}>{title}</strong>
        <span id={textId}>{text}</span>
      </div>
      <button
        type="button"
        role="switch"
        className="switch"
        aria-checked={on}
        aria-labelledby={titleId}
        aria-describedby={textId}
        disabled={disabled}
        onClick={() => {
          onChange(!on);
        }}
      >
        <span className="switch-track">
          <span className="switch-knob" />
        </span>
      </button>
    </div>
  );
}

function SettingsCard({
  title,
  children,
  className = '',
}: {
  readonly title: string;
  readonly children: React.ReactNode;
  readonly className?: string;
}): React.JSX.Element {
  const id = useId();
  return (
    <section className={`settings-card ${className}`.trim()} aria-labelledby={id}>
      <h2 id={id} className="settings-card-title">
        {title}
      </h2>
      <div className="settings-card-body">{children}</div>
    </section>
  );
}

interface SettingsPageProps {
  readonly history: LocalHistory;
  readonly favorites: FavoritesStore;
  /** Erases everything Zap keeps in this browser. */
  readonly onErase: () => void;
}

/** Settings (D-036): history on / off, the data kept in this browser, support. */
export function SettingsPage({
  history,
  favorites,
  onErase,
}: SettingsPageProps): React.JSX.Element {
  const t = useMessages(messages);
  const locale = useLocale();
  const settings = useStore(history, () => history.settings());
  const files = useStore(history.files, () => history.files.list());
  const tools = useStore(history.tools, () => history.tools.list());
  const favoriteList = useStore(favorites, () => favorites.list());
  const [confirming, setConfirming] = useState(false);
  const [erased, setErased] = useState(false);

  function change(name: HistorySetting): (on: boolean) => void {
    return (on) => {
      history.change(name, on);
    };
  }

  const stored: readonly [string, string][] = [
    [t.favorites, t.tools(favoriteList.length)],
    [t.recentFiles, t.names(files.length)],
    [t.recentToolsShort, t.tools(tools.length)],
    [t.fileCopies, t.none],
    [t.preferences, t.preferencesList],
  ];

  return (
    <div className="page page-narrow">
      <h1 className="display-title page-title">{t.title}</h1>
      <SettingsCard title={t.history}>
        <SettingRow
          title={t.recentFiles}
          text={t.recentFilesText}
          on={settings.recentFiles}
          onChange={change('recentFiles')}
        />
        <SettingRow
          title={t.keepCopies}
          text={t.keepCopiesText}
          on={settings.keepFileCopies}
          onChange={change('keepFileCopies')}
          disabled
          indented
        />
        <SettingRow
          title={t.recentTools}
          text={t.recentToolsText}
          on={settings.recentTools}
          onChange={change('recentTools')}
        />
      </SettingsCard>
      <SettingsCard title={t.browserData}>
        <div className="settings-data">
          <p className="muted">{t.browserDataIntro}</p>
          <dl className="settings-stored">
            {stored.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {confirming ? (
            <div className="settings-confirm" role="group" aria-label={t.confirmGroup}>
              <p>{t.confirmText}</p>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  onErase();
                  setConfirming(false);
                  setErased(true);
                }}
              >
                {t.confirmYes}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setConfirming(false);
                }}
              >
                {t.cancel}
              </button>
            </div>
          ) : (
            <div className="settings-erase">
              <button
                type="button"
                className="btn btn-danger-outline"
                onClick={() => {
                  setErased(false);
                  setConfirming(true);
                }}
              >
                {t.erase}
              </button>
              <span className="muted">{t.eraseNote}</span>
            </div>
          )}
          <p role="status" className="settings-status">
            {erased ? t.erased : ''}
          </p>
        </div>
      </SettingsCard>
      <SettingsCard title={t.support}>
        <div className="settings-support">
          <p className="muted">{t.linkSoon}</p>
          <button type="button" className="btn btn-accent" disabled>
            {t.supportZap}
          </button>
        </div>
      </SettingsCard>
      {/* Phones only (settings.css): on a computer the sidebar holds these links (D-049). */}
      <SettingsCard title={t.more} className="settings-more">
        <ul className="settings-links">
          <li>
            <Link to={FAVORITES_PATH}>{t.favorites}</Link>
          </li>
          <li>
            <a href={`${REPOSITORY}/issues`}>{t.suggestTool}</a>
          </li>
          <li>
            <Link to="/#about">{t.about}</Link>
          </li>
          <li>
            <Link to={SHORTCUTS_PATH}>{t.shortcuts}</Link>
          </li>
          <li>
            <a href={REPOSITORY}>{t.sourceCode}</a>
          </li>
        </ul>
        <p className="settings-version muted">
          v{RELEASE.version} · {releaseDate(locale)}
        </p>
      </SettingsCard>
    </div>
  );
}
