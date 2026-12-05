import type { ToolAlias } from '../../app/registry/ToolRegistry';
import type { OrganizerPresetName } from './presets';

/** Id of the organiser in the registry and the catalogue: its favourite is shared by all aliases. */
export const PDF_ORGANIZER_ID = 'pdf-organizer';

/** An alias whose preset is checked by the compiler: a typo does not build. */
export type OrganizerAlias = ToolAlias & { readonly preset: OrganizerPresetName };

/** The entry points of the organiser: addresses and search entries, all on the same screen. */
export const ORGANIZER_ALIASES = [
  {
    slug: 'pdf-organizer',
    path: '/pdf/organize',
    title: { en: 'Organize a PDF', fr: 'Réorganiser un PDF' },
    description: {
      en: 'Build a new PDF from the pages of your files.',
      fr: 'Assemble un nouveau PDF à partir des pages de tes fichiers.',
    },
    preset: 'organize',
  },
  {
    slug: 'pdf-merge',
    path: '/pdf/merge',
    title: { en: 'Merge PDF files', fr: 'Fusionner des PDF' },
    description: {
      en: 'Combine several PDF files into one, in the order you choose.',
      fr: 'Réunis plusieurs PDF en un seul, dans l’ordre que tu choisis.',
    },
    preset: 'merge',
  },
  {
    slug: 'pdf-split',
    path: '/pdf/split',
    title: { en: 'Split a PDF', fr: 'Découper un PDF' },
    description: {
      en: 'Split a PDF into several files: by ranges, every N pages or page by page.',
      fr: 'Sépare un PDF en plusieurs fichiers : par plages, toutes les N pages ou page par page.',
    },
    preset: 'split',
  },
  {
    slug: 'pdf-extract',
    path: '/pdf/extract',
    title: { en: 'Extract pages', fr: 'Extraire des pages' },
    description: {
      en: 'Keep only the pages you need.',
      fr: 'Garde seulement les pages dont tu as besoin.',
    },
    preset: 'extract',
  },
  {
    slug: 'pdf-delete-pages',
    path: '/pdf/delete-pages',
    title: { en: 'Delete pages', fr: 'Supprimer des pages' },
    description: {
      en: 'Remove the pages you do not need from a PDF.',
      fr: 'Retire les pages en trop d’un PDF.',
    },
    preset: 'delete',
  },
] as const satisfies readonly OrganizerAlias[];
