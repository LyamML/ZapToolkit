import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { DIFF_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const DIFF_ID = 'diff';

export const diff: ToolDefinition = {
  id: DIFF_ID,
  aliases: DIFF_ALIASES,
  keywords: ['text-diff', 'markdown-diff', 'file-compare', 'unified diff', 'side by side'],
  // Texts compared here are often configuration files, which may hold secrets: nothing is kept.
  recentFiles: false,
  page: lazy(() => import('./DiffPage')),
};
