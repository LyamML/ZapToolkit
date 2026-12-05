import { useId, useState } from 'react';

import type { FavoritesStore } from '../favorites/FavoritesStore';
import type { HistorySetting, LocalHistory } from '../local/LocalHistory';
import { useStore } from '../local/useStore';

function plural(count: number, one: string, many: string): string {
  return `${String(count)} ${count <= 1 ? one : many}`;
}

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
}: {
  readonly title: string;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  const id = useId();
  return (
    <section className="settings-card" aria-labelledby={id}>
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

/** Paramètres (D-036): history on / off, the data kept in this browser, support. */
export function SettingsPage({
  history,
  favorites,
  onErase,
}: SettingsPageProps): React.JSX.Element {
  const settings = useStore(history, () => history.settings());
  const files = useStore(history.files, () => history.files.list());
  const tools = useStore(history.tools, () => history.tools.list());
  const favoriteList = useStore(favorites, () => favorites.list());
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState('');

  function change(name: HistorySetting): (on: boolean) => void {
    return (on) => {
      history.change(name, on);
    };
  }

  const stored: readonly [string, string][] = [
    ['Favoris', plural(favoriteList.length, 'outil', 'outils')],
    ['Fichiers récents', plural(files.length, 'nom', 'noms')],
    ['Outils récents', plural(tools.length, 'outil', 'outils')],
    ['Copies de fichiers', 'aucune'],
    ['Préférences', 'thème, barre latérale, réglages de cette page'],
  ];

  return (
    <div className="page page-narrow">
      <h1 className="display-title page-title">Paramètres</h1>
      <SettingsCard title="Historique">
        <SettingRow
          title="Fichiers récents"
          text="Garder le nom des derniers fichiers ouverts, pour les retrouver sur l’accueil."
          on={settings.recentFiles}
          onChange={change('recentFiles')}
        />
        <SettingRow
          title="Garder une copie des fichiers récents"
          text="Pour rouvrir un fichier sans le chercher. La copie reste dans ce navigateur. Bientôt disponible."
          on={settings.keepFileCopies}
          onChange={change('keepFileCopies')}
          disabled
          indented
        />
        <SettingRow
          title="Outils récemment utilisés"
          text="Garder les derniers outils ouverts, pour les retrouver dans Récents."
          on={settings.recentTools}
          onChange={change('recentTools')}
        />
      </SettingsCard>
      <SettingsCard title="Données de ce navigateur">
        <div className="settings-data">
          <p className="muted">
            Tout ce que Zap garde est dans ce navigateur, nulle part ailleurs :
          </p>
          <dl className="settings-stored">
            {stored.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {confirming ? (
            <div className="settings-confirm" role="group" aria-label="Confirmer l’effacement">
              <p>Tout effacer ? On ne pourra pas revenir en arrière.</p>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  onErase();
                  setConfirming(false);
                  setStatus('Tout est effacé.');
                }}
              >
                Oui, tout effacer
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setConfirming(false);
                }}
              >
                Annuler
              </button>
            </div>
          ) : (
            <div className="settings-erase">
              <button
                type="button"
                className="btn btn-danger-outline"
                onClick={() => {
                  setStatus('');
                  setConfirming(true);
                }}
              >
                Tout effacer
              </button>
              <span className="muted">On te demande de confirmer avant.</span>
            </div>
          )}
          <p role="status" className="settings-status">
            {status}
          </p>
        </div>
      </SettingsCard>
      <SettingsCard title="Soutenir">
        <div className="settings-support">
          <p className="muted">[Lien à venir.]</p>
          <button type="button" className="btn btn-accent" disabled>
            Soutenir Zap
          </button>
        </div>
      </SettingsCard>
    </div>
  );
}
