import type { Locale, LocalText } from '../../app/i18n/Locale';

/**
 * What changes from one entry point of the organiser to another (D-025, D-027, D-039).
 * Every entry point shows the same screen: only the guide, the name of the new file and
 * whether the split choices are open at first differ.
 */
export interface OrganizerPreset {
  /** Added to the output file name, in the language of the page: "quote-merged.pdf". */
  readonly suffix: LocalText;
  readonly steps: Readonly<Record<Locale, readonly string[]>>;
  /** The split choices are open from the start, and the main button saves the parts. */
  readonly splitFirst: boolean;
}

const SAVE_STEP: LocalText = {
  en: 'Click “Save”: the PDF is created in your browser.',
  fr: 'Clique sur « Enregistrer » : le PDF est créé dans ton navigateur.',
};
const ORGANIZED: LocalText = { en: 'organized', fr: 'organise' };

export const PRESETS = {
  organize: {
    suffix: ORGANIZED,
    splitFirst: false,
    steps: {
      en: [
        'Drop one or more PDF files.',
        'Build your new PDF: drag the pages, select them for the actions on the right, or right-click a page.',
        SAVE_STEP.en,
      ],
      fr: [
        'Dépose un ou plusieurs PDF.',
        'Compose ton nouveau PDF : glisse les pages, choisis-les pour les actions de droite, ou fais un clic droit sur une page.',
        SAVE_STEP.fr,
      ],
    },
  },
  merge: {
    suffix: { en: 'merged', fr: 'fusionne' },
    splitFirst: false,
    steps: {
      en: [
        'Drop the PDF files to combine.',
        'The pages follow the order of the files: drag them, or use “To the start” and “To the end”.',
        SAVE_STEP.en,
      ],
      fr: [
        'Dépose les PDF à réunir.',
        'Les pages suivent l’ordre des fichiers : glisse-les, ou utilise « Au début » et « À la fin ».',
        SAVE_STEP.fr,
      ],
    },
  },
  split: {
    suffix: ORGANIZED,
    splitFirst: true,
    steps: {
      en: [
        'Drop the PDF to split.',
        'Turn on “Split into several files”, then choose how: by ranges, every N pages, page by page, or click between two pages.',
        'Click “Save”: one PDF if there is a single part, a ZIP otherwise.',
      ],
      fr: [
        'Dépose le PDF à découper.',
        'Active « Découper en plusieurs fichiers », puis choisis comment : par plages, toutes les N pages, page par page, ou clique entre deux pages.',
        'Clique sur « Enregistrer » : un PDF s’il n’y en a qu’une, un ZIP sinon.',
      ],
    },
  },
  extract: {
    suffix: { en: 'extracted', fr: 'extrait' },
    splitFirst: false,
    steps: {
      en: [
        'Drop the PDF.',
        'Click the pages to keep, or type their numbers in “Select by number”.',
        'Click “Keep only”, then “Save”.',
      ],
      fr: [
        'Dépose le PDF.',
        'Clique sur les pages à garder, ou tape leurs numéros dans « Sélectionner par numéros ».',
        'Clique sur « Garder seulement », puis sur « Enregistrer ».',
      ],
    },
  },
  delete: {
    suffix: ORGANIZED,
    splitFirst: false,
    steps: {
      en: [
        'Drop the PDF.',
        'Click the extra pages, then “Remove”; or press Delete on a page.',
        SAVE_STEP.en,
      ],
      fr: [
        'Dépose le PDF.',
        'Clique sur les pages en trop, puis sur « Retirer » ; ou appuie sur Suppr sur une page.',
        SAVE_STEP.fr,
      ],
    },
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
