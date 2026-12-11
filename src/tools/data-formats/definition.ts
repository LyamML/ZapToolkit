import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { DATA_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const DATA_FORMATS_ID = 'data-formats';

export const dataFormats: ToolDefinition = {
  id: DATA_FORMATS_ID,
  aliases: DATA_ALIASES,
  keywords: ['yaml-json', 'xml-json', 'toml-json', 'json-xml', 'json-toml', 'csv-delimiter'],
  // Exports and configurations may hold customer data or tokens: never in the recent
  // files (spec 2.1, postconditions; D-065 § 6).
  recentFiles: false,
  page: lazy(() => import('./DataFormatsPage')),
};
