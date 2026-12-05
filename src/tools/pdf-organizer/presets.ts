/** What changes from one entry point of the organiser to another (D-025, D-027, D-035). */
export interface OrganizerPreset {
  /** Name of the entry point in the tabs under the title. */
  readonly tabLabel: string;
  /** Added to the output file name: "devis-fusionne.pdf". */
  readonly suffix: string;
  readonly steps: readonly string[];
  /** The split form is shown on the page and drives the main button. */
  readonly splitFirst: boolean;
  /** "Garder" next to the actions on the selected pages (extract). */
  readonly keepSelection: boolean;
}

const SAVE_STEP = 'Clique sur « Enregistrer » : le PDF est créé dans ton navigateur.';

export const PRESETS = {
  organize: {
    tabLabel: 'Tout organiser',
    suffix: 'organise',
    splitFirst: false,
    keepSelection: false,
    steps: [
      'Dépose un ou plusieurs PDF.',
      'Compose ton nouveau PDF : glisse les pages, clique pour les choisir, ou utilise les boutons qui apparaissent sur une page.',
      SAVE_STEP,
    ],
  },
  merge: {
    tabLabel: 'Fusionner',
    suffix: 'fusionne',
    splitFirst: false,
    keepSelection: false,
    steps: [
      'Dépose les PDF à réunir.',
      'Range les fichiers avec leurs flèches, ou glisse les pages une à une.',
      SAVE_STEP,
    ],
  },
  split: {
    tabLabel: 'Découper',
    suffix: 'organise',
    splitFirst: true,
    keepSelection: false,
    steps: [
      'Dépose le PDF à découper.',
      'Choisis comment le découper : par plages, toutes les N pages ou page par page.',
      'Clique sur « Enregistrer les parties » : un PDF s’il n’y en a qu’une, un ZIP sinon.',
    ],
  },
  extract: {
    tabLabel: 'Extraire des pages',
    suffix: 'extrait',
    splitFirst: false,
    keepSelection: true,
    steps: [
      'Dépose le PDF.',
      'Clique sur les pages à garder, ou tape leurs numéros dans « Plus d’options ».',
      'Clique sur « Garder », puis sur « Enregistrer ».',
    ],
  },
  delete: {
    tabLabel: 'Retirer des pages',
    suffix: 'organise',
    splitFirst: false,
    keepSelection: false,
    steps: [
      'Dépose le PDF.',
      'Clique sur les pages en trop, puis sur « Retirer » ; ou utilise la corbeille d’une page.',
      SAVE_STEP,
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
