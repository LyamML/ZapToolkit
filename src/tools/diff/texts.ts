import { defineMessages } from '../../app/i18n/translations';
import type { Granularity } from '../../engines/diff/InlineDiff';
import type { JsonChange } from '../../engines/diff/JsonDiff';
import type { DiffMode, DiffNotice, DiffSide, DiffView } from './DiffSession';

type FileNotice = Extract<DiffNotice, { readonly side: DiffSide }>['code'];
type WorkerNotice = Exclude<DiffNotice, { readonly side: DiffSide }>['code'];

const plural = (n: string, one: boolean, singular: string, many: string): string =>
  `${n} ${one ? singular : many}`;

/** The interface texts of the diff checker (D-042), English first. Counts come formatted. */
export const texts = defineMessages({
  en: {
    toolName: 'Diff checker',
    subtitle: 'What changed between two texts or two JSON files.',
    modes: { legend: 'Compare', text: 'Texts', json: 'JSON' } satisfies Record<
      DiffMode | 'legend',
      string
    >,
    sides: { old: 'Original', new: 'Changed' } satisfies Record<DiffSide, string>,
    placeholders: {
      old: 'Paste the first version, or drop a file here…',
      new: 'Paste the second version, or drop a file here…',
    } satisfies Record<DiffSide, string>,
    openFile: 'Open a file',
    openFileOn: (side: string) => `Open a file · ${side}`,
    lines: (n: string, one: boolean) => plural(n, one, 'line', 'lines'),
    swap: 'Swap',
    clear: 'Clear',
    example: 'Try with an example',
    options: 'Options',
    ignoreWhitespace: 'Ignore spaces',
    ignoreCase: 'Ignore case',
    granularity: 'Mark',
    granularities: { word: 'Words', char: 'Letters' } satisfies Record<Granularity, string>,
    view: 'View',
    views: { split: 'Side by side', unified: 'Unified' } satisfies Record<DiffView, string>,
    results: 'Differences',
    waiting: 'Paste or open a text on each side to see what changed.',
    comparing: 'Comparing…',
    stats: {
      added: (n: string) => `${n} added`,
      removed: (n: string) => `${n} removed`,
      changed: (n: string) => `${n} changed`,
    },
    summary: (added: string, removed: string, changed: string) =>
      `Lines: ${added} added, ${removed} removed, ${changed} changed.`,
    identical: 'The two texts are identical.',
    identicalIgnoring: 'The two texts are the same, spaces or case aside.',
    finalNewline: 'Only one of the two ends with a line break: its last line counts as changed.',
    copyPatch: 'Copy as patch',
    copied: 'Copied',
    patchCopied: 'Patch copied.',
    fold: (n: string, one: boolean) =>
      `Show ${plural(n, one, 'unchanged line', 'unchanged lines')}`,
    showMore: (n: string) => `Show ${n} more rows`,
    rowsShown: (shown: string, total: string) => `${shown} of ${total} rows shown.`,
    lineLabel: 'Line',
    textColumn: 'Text',
    signs: { removed: 'Removed', added: 'Added' },
    json: {
      same: 'The two documents hold the same values.',
      path: 'Path',
      kind: 'Change',
      old: 'Before',
      new: 'After',
      kinds: { added: 'Added', removed: 'Removed', changed: 'Changed' } satisfies Record<
        JsonChange['kind'],
        string
      >,
      summary: (added: string, removed: string, changed: string) =>
        `Values: ${added} added, ${removed} removed, ${changed} changed.`,
      firstOnly: (shown: string, total: string) => `The first ${shown} of ${total} changes.`,
      fault: (side: string, message: string) => `${side}: ${message}`,
      tooLarge: 'over 10 MB, too large to compare.',
      tooDeep: 'nested over 512 levels deep, too deep to read.',
    },
    notices: {
      'too-large': (name: string) => `${name} is over 10 MB: too large to compare here.`,
      'not-text': (name: string) => `${name} is not a text file.`,
      unreadable: (name: string) => `${name} cannot be read: it may have been moved or deleted.`,
    } satisfies Record<FileNotice, (name: string) => string>,
    failures: {
      timeout: 'These texts take too long to compare. Try smaller pieces of them.',
      'no-worker': 'This browser cannot compare in the background (no Web Workers).',
      'worker-failed': 'The comparison stopped unexpectedly. Try again.',
    } satisfies Record<WorkerNotice, string>,
    help: {
      steps: [
        'Paste or open the first version on the left, the second on the right: what changed shows at once.',
        'Choose side by side or unified, and open the folded lines to see more around a change.',
        'Copy the result as a patch, for git apply or a code review.',
      ],
      tips: [
        'In JSON mode, the order of keys and the layout do not count: only values do.',
        'Ignore spaces to see past a new indentation, and case for texts typed differently.',
        'Nothing you paste or open leaves your browser, and nothing is kept.',
      ],
    },
  },
  fr: {
    toolName: 'Comparateur',
    subtitle: 'Ce qui change entre deux textes ou deux JSON.',
    modes: { legend: 'Comparer', text: 'Des textes', json: 'Du JSON' },
    sides: { old: 'Original', new: 'Modifié' },
    placeholders: {
      old: 'Colle la première version, ou dépose un fichier ici…',
      new: 'Colle la seconde version, ou dépose un fichier ici…',
    },
    openFile: 'Ouvrir un fichier',
    openFileOn: (side: string) => `Ouvrir un fichier · ${side}`,
    lines: (n: string, one: boolean) => plural(n, one, 'ligne', 'lignes'),
    swap: 'Inverser',
    clear: 'Effacer',
    example: 'Essayer avec un exemple',
    options: 'Options',
    ignoreWhitespace: 'Ignorer les espaces',
    ignoreCase: 'Ignorer la casse',
    granularity: 'Marquer',
    granularities: { word: 'Les mots', char: 'Les lettres' },
    view: 'Vue',
    views: { split: 'Côte à côte', unified: 'Unifiée' },
    results: 'Différences',
    waiting: 'Colle ou ouvre un texte de chaque côté pour voir ce qui change.',
    comparing: 'Comparaison…',
    stats: {
      added: (n: string) => `${n} ajout${n === '0' || n === '1' ? '' : 's'}`,
      removed: (n: string) => `${n} retrait${n === '0' || n === '1' ? '' : 's'}`,
      changed: (n: string) => `${n} modif${n === '0' || n === '1' ? '' : 's'}`,
    },
    summary: (added: string, removed: string, changed: string) =>
      `Lignes\u00a0: ${added} ajoutées, ${removed} retirées, ${changed} modifiées.`,
    identical: 'Les deux textes sont identiques.',
    identicalIgnoring: 'Les deux textes sont les mêmes, aux espaces ou à la casse près.',
    finalNewline:
      'Un seul des deux finit par un retour à la ligne\u00a0: sa dernière ligne compte comme modifiée.',
    copyPatch: 'Copier en patch',
    copied: 'Copié',
    patchCopied: 'Patch copié.',
    fold: (n: string, one: boolean) =>
      `Afficher ${plural(n, one, 'ligne inchangée', 'lignes inchangées')}`,
    showMore: (n: string) => `Afficher ${n} lignes de plus`,
    rowsShown: (shown: string, total: string) => `${shown} lignes sur ${total} affichées.`,
    lineLabel: 'Ligne',
    textColumn: 'Texte',
    signs: { removed: 'Retirée', added: 'Ajoutée' },
    json: {
      same: 'Les deux documents ont les mêmes valeurs.',
      path: 'Chemin',
      kind: 'Changement',
      old: 'Avant',
      new: 'Après',
      kinds: { added: 'Ajout', removed: 'Retrait', changed: 'Modif' },
      summary: (added: string, removed: string, changed: string) =>
        `Valeurs\u00a0: ${added} ajoutées, ${removed} retirées, ${changed} modifiées.`,
      firstOnly: (shown: string, total: string) =>
        `Les ${shown} premiers changements sur ${total}.`,
      fault: (side: string, message: string) => `${side}\u00a0: ${message}`,
      tooLarge: 'plus de 10\u00a0Mo, trop gros pour être comparé.',
      tooDeep: 'imbriqué sur plus de 512 niveaux, trop profond pour être lu.',
    },
    notices: {
      'too-large': (name: string) =>
        `${name} dépasse 10\u00a0Mo\u00a0: trop gros pour être comparé ici.`,
      'not-text': (name: string) => `${name} n’est pas un fichier texte.`,
      unreadable: (name: string) =>
        `${name} ne se lit pas\u00a0: il a peut-être été déplacé ou supprimé.`,
    },
    failures: {
      timeout: 'Ces textes sont trop longs à comparer. Essaie avec des morceaux plus petits.',
      'no-worker': 'Ce navigateur ne sait pas comparer en arrière-plan (pas de Web Workers).',
      'worker-failed': 'La comparaison s’est arrêtée sans prévenir. Réessaie.',
    },
    help: {
      steps: [
        'Colle ou ouvre la première version à gauche, la seconde à droite\u00a0: les changements s’affichent aussitôt.',
        'Choisis la vue côte à côte ou unifiée, et déplie les lignes repliées pour voir autour d’un changement.',
        'Copie le résultat en patch, pour git apply ou une relecture de code.',
      ],
      tips: [
        'En mode JSON, l’ordre des clés et la mise en forme ne comptent pas\u00a0: seules les valeurs comptent.',
        'Ignore les espaces pour passer outre une nouvelle indentation, et la casse pour des textes tapés autrement.',
        'Rien de ce que tu colles ou ouvres ne quitte ton navigateur, et rien n’est gardé.',
      ],
    },
  },
});
