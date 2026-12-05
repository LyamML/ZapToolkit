import { lazy } from 'react';

import type { ToolAlias, ToolDefinition } from '../../app/registry/ToolRegistry';
import type { OrganizerPresetName } from './presets';

/** An alias whose preset is checked by the compiler: a typo does not build. */
type OrganizerAlias = ToolAlias & { readonly preset: OrganizerPresetName };

export const pdfOrganizer: ToolDefinition = {
  id: 'pdf-organizer',
  aliases: [
    {
      slug: 'pdf-organizer',
      path: '/pdf/organiser',
      title: 'Organiser un PDF',
      description: 'Réordonne, pivote, retire ou extrait des pages, dans un ou plusieurs PDF.',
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
  ] satisfies readonly OrganizerAlias[],
  keywords: ['pdf-reorder', 'pdf-rotate', 'pdf-reverse', 'pdf-extract-odd-even'],
  page: lazy(() => import('./PdfOrganizerPage')),
};
