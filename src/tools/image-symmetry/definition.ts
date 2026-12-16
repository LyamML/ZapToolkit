import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';

/** Id of the tool in the registry and the catalogue. */
export const IMAGE_SYMMETRY_ID = 'image-symmetry';

export const imageSymmetry: ToolDefinition = {
  id: IMAGE_SYMMETRY_ID,
  aliases: [
    {
      slug: 'image-symmetry',
      path: '/images/symmetry',
      title: { en: 'Image symmetry', fr: 'Symétrie d’image' },
      description: {
        en: 'Slide a mirror line over an image: one side is reflected on the other.',
        fr: 'Glisse une ligne miroir sur une image : un côté se reflète sur l’autre.',
      },
      preset: '',
    },
  ],
  keywords: ['mirror-image', 'image-mirror', 'miroir', 'reflet', 'kaleidoscope'],
  page: lazy(() => import('./SymmetryPage')),
};
