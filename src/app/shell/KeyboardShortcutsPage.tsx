import { defineMessages, useMessages } from '../i18n/translations';

interface Shortcut {
  readonly keys: readonly string[];
  readonly action: string;
}

interface ShortcutGroup {
  readonly title: string;
  readonly shortcuts: readonly Shortcut[];
}

const messages = defineMessages({
  en: {
    title: 'Keyboard shortcuts',
    mac: 'On a Mac, Ctrl is the ⌘ key.',
    groups: [
      {
        title: 'Everywhere',
        shortcuts: [{ keys: ['Ctrl', 'K'], action: 'Go to the tool search.' }],
      },
      {
        title: 'Home',
        shortcuts: [{ keys: ['Ctrl', 'V'], action: 'Open a copied file.' }],
      },
      {
        title: 'Organize PDF',
        shortcuts: [
          { keys: ['Ctrl', 'V'], action: 'Add copied PDF files.' },
          { keys: ['Ctrl', 'Z'], action: 'Undo the last change to the pages.' },
          { keys: ['Ctrl', 'Y'], action: 'Redo what was just undone (or Ctrl Shift Z).' },
          { keys: ['Shift', 'click'], action: 'Tick every page between two clicks.' },
        ],
      },
    ] as readonly ShortcutGroup[],
  },
  fr: {
    title: 'Raccourcis clavier',
    mac: 'Sur Mac, Ctrl se fait avec la touche ⌘.',
    groups: [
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
    ],
  },
});

/** The keyboard shortcuts of the site. On a Mac, Ctrl is ⌘. */
export function KeyboardShortcutsPage(): React.JSX.Element {
  const t = useMessages(messages);
  return (
    <div className="text-page">
      <h1>{t.title}</h1>
      <p className="muted">{t.mac}</p>
      {t.groups.map((group) => (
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
