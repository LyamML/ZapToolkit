import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { COLOR_CONTRAST_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue. */
export const COLOR_CONTRAST_ID = 'color-contrast';

export const colorContrast: ToolDefinition = {
  id: COLOR_CONTRAST_ID,
  aliases: COLOR_CONTRAST_ALIASES,
  keywords: ['color contrast', 'wcag 2', 'text and background', 'contraste de couleurs'],
  page: lazy(() => import('./ColorContrastPage')),
};
