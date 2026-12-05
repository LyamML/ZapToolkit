/** What changes from one entry point of the organiser to another (D-025, D-027). */
export interface OrganizerPreset {
  /** Added to the output file name: "devis-fusionne.pdf". */
  readonly suffix: string;
  readonly downloadLabel: string;
  readonly steps: readonly string[];
  /** The split panel is the main action. */
  readonly splitFirst: boolean;
}

const DOWNLOAD = 'Télécharger le PDF';

export const PRESETS = {
  organize: {
    suffix: 'organise',
    downloadLabel: DOWNLOAD,
    splitFirst: false,
    steps: [
      'Dépose un ou plusieurs PDF.',
      'Réorganise les pages : glisse-les, ou coche-les puis utilise les boutons.',
      'Télécharge le résultat.',
    ],
  },
  merge: {
    suffix: 'fusionne',
    downloadLabel: 'Télécharger le PDF fusionné',
    splitFirst: false,
    steps: [
      'Dépose les PDF à réunir.',
      'Range les fichiers dans l’ordre voulu, ou déplace des pages une à une.',
      'Télécharge le PDF fusionné.',
    ],
  },
  split: {
    suffix: 'organise',
    downloadLabel: DOWNLOAD,
    splitFirst: true,
    steps: [
      'Dépose le PDF à découper.',
      'Choisis comment le découper : par plages, toutes les N pages ou page par page.',
      'Télécharge les parties : un PDF s’il n’y en a qu’une, un ZIP sinon.',
    ],
  },
  extract: {
    suffix: 'extrait',
    downloadLabel: DOWNLOAD,
    splitFirst: false,
    steps: [
      'Dépose le PDF.',
      'Coche les pages à garder, ou tape leurs numéros (1-3, 7).',
      'Clique sur « Garder la sélection », puis télécharge.',
    ],
  },
  delete: {
    suffix: 'organise',
    downloadLabel: DOWNLOAD,
    splitFirst: false,
    steps: [
      'Dépose le PDF.',
      'Coche les pages à retirer, ou tape leurs numéros (1-3, 7).',
      'Clique sur « Retirer la sélection », puis télécharge.',
    ],
  },
} as const satisfies Readonly<Record<string, OrganizerPreset>>;

/** The entry points of the organiser; the tool definition can only name one of these. */
export type OrganizerPresetName = keyof typeof PRESETS;

export function isPresetName(name: string): name is OrganizerPresetName {
  return Object.hasOwn(PRESETS, name);
}

/** The preset of an alias. An unknown name is a bug in the tool definition: fail loudly. */
export function presetFor(name: string): OrganizerPreset {
  if (!isPresetName(name)) {
    throw new RangeError(`Unknown PDF organiser preset "${name}"`);
  }
  return PRESETS[name];
}
