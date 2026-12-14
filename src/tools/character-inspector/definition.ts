import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { CHARACTERS_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const CHARACTERS_ID = 'character-inspector';

export const characterInspector: ToolDefinition = {
  id: CHARACTERS_ID,
  aliases: CHARACTERS_ALIASES,
  keywords: ['zero-width', 'homoglyph', 'confusable', 'line endings', 'nfc', 'normalize'],
  // The text may be anything, a password included: nothing is kept.
  recentFiles: false,
  page: lazy(() => import('./CharactersPage')),
};
