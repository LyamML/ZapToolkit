import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { UNIT_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const UNIT_CONVERTER_ID = 'unit-converter';

export const unitConverter: ToolDefinition = {
  id: UNIT_CONVERTER_ID,
  aliases: UNIT_ALIASES,
  keywords: ['inch', 'pouce', 'fahrenheit', 'celsius', 'gio', 'gib', 'mpg', 'psi', 'kcal'],
  // No file: nothing goes into the recent files, only the tool into the recent tools.
  recentFiles: false,
  page: lazy(() => import('./UnitConverterPage')),
};
