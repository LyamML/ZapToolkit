import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { TEXT_CLEANER_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const TEXT_CLEANER_ID = 'text-cleaner';

export const textCleaner: ToolDefinition = {
  id: TEXT_CLEANER_ID,
  aliases: TEXT_CLEANER_ALIASES,
  keywords: ['trim', 'dedupe', 'whitespace', 'nbsp', 'emoji', 'espaces insécables', 'nettoyage'],
  // The text may be a draft, a letter, anything private: nothing is kept.
  recentFiles: false,
  page: lazy(() => import('./CleanerPage')),
};
