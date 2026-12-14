import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { NUMBER_BASES_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const NUMBER_BASES_ID = 'number-bases';

export const numberBases: ToolDefinition = {
  id: NUMBER_BASES_ID,
  aliases: NUMBER_BASES_ALIASES,
  keywords: ['base converter', 'radix', 'hex', 'binary', 'octal', 'two’s complement', 'bits'],
  // A number is not a file: nothing goes into the recent files.
  recentFiles: false,
  page: lazy(() => import('./NumberBasesPage')),
};
