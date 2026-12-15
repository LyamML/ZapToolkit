import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { DATE_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const DATE_CONVERTER_ID = 'date-converter';

export const dateConverter: ToolDefinition = {
  id: DATE_CONVERTER_ID,
  aliases: DATE_ALIASES,
  keywords: [
    'epoch',
    'posix',
    'iso 8601',
    'rfc 2822',
    'semaine iso',
    'il y a',
    'discord',
    'telegram',
    'slack',
    'html time',
    'time tag',
  ],
  // No file: nothing goes into the recent files (spec 2.8, postconditions).
  recentFiles: false,
  page: lazy(() => import('./DateConverterPage')),
};
