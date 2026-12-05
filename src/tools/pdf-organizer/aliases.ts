import type { ToolAlias } from '../../app/registry/ToolRegistry';
import type { OrganizerPresetName } from './presets';

/** An alias whose preset is checked by the compiler: a typo does not build. */
export type OrganizerAlias = ToolAlias & { readonly preset: OrganizerPresetName };

/** The entry points of the organiser: addresses and search entries, all on the same screen. */
export const ORGANIZER_ALIASES = [
  {
    slug: 'pdf-organizer',
    path: '/pdf/organiser',
    title: 'Réorganiser un PDF',
    description: 'Assemble un nouveau PDF à partir des pages de tes fichiers.',
    preset: 'organize',
  },
  {
    slug: 'pdf-merge',
    path: '/pdf/fusionner',
    title: 'Fusionner des PDF',
    description: 'Réunis plusieurs PDF en un seul, dans l’ordre que tu choisis.',
    preset: 'merge',
  },
  {
    slug: 'pdf-split',
    path: '/pdf/decouper',
    title: 'Découper un PDF',
    description:
      'Sépare un PDF en plusieurs fichiers : par plages, toutes les N pages ou page par page.',
    preset: 'split',
  },
  {
    slug: 'pdf-extract',
    path: '/pdf/extraire',
    title: 'Extraire des pages',
    description: 'Garde seulement les pages dont tu as besoin.',
    preset: 'extract',
  },
  {
    slug: 'pdf-delete-pages',
    path: '/pdf/supprimer-des-pages',
    title: 'Supprimer des pages',
    description: 'Retire les pages en trop d’un PDF.',
    preset: 'delete',
  },
] as const satisfies readonly OrganizerAlias[];
