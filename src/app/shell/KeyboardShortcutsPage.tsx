export const SHORTCUTS_PATH = '/raccourcis-clavier';
export const SHORTCUTS_TITLE = 'Raccourcis clavier';

interface Shortcut {
  readonly keys: readonly string[];
  readonly action: string;
}

const GROUPS: readonly { readonly title: string; readonly shortcuts: readonly Shortcut[] }[] = [
  {
    title: 'Partout',
    shortcuts: [{ keys: ['Ctrl', 'K'], action: 'Aller à la recherche d’outils.' }],
  },
  {
    title: 'Accueil',
    shortcuts: [{ keys: ['Ctrl', 'V'], action: 'Ouvrir un fichier copié.' }],
  },
  {
    title: 'Réorganiser PDF',
    shortcuts: [
      { keys: ['Ctrl', 'V'], action: 'Ajouter des PDF copiés.' },
      { keys: ['Ctrl', 'Z'], action: 'Annuler la dernière modification des pages.' },
      { keys: ['Ctrl', 'Y'], action: 'Rétablir ce qui vient d’être annulé (ou Ctrl Maj Z).' },
      { keys: ['Maj', 'clic'], action: 'Cocher toutes les pages entre deux clics.' },
    ],
  },
];

/** The keyboard shortcuts of the site. On a Mac, Ctrl is ⌘. */
export function KeyboardShortcutsPage(): React.JSX.Element {
  return (
    <div className="text-page">
      <h1>{SHORTCUTS_TITLE}</h1>
      <p className="muted">Sur Mac, Ctrl se fait avec la touche ⌘.</p>
      {GROUPS.map((group) => (
        <section key={group.title}>
          <h2>{group.title}</h2>
          <dl className="shortcuts">
            {group.shortcuts.map((shortcut) => (
              <div key={shortcut.action} className="shortcut">
                <dt>
                  {shortcut.keys.map((key) => (
                    <kbd key={key} className="kbd">
                      {key}
                    </kbd>
                  ))}
                </dt>
                <dd>{shortcut.action}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
