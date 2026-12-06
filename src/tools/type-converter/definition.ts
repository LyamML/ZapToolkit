import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { CONVERTER_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const TYPE_CONVERTER_ID = 'type-converter';

export const typeConverter: ToolDefinition = {
  id: TYPE_CONVERTER_ID,
  aliases: CONVERTER_ALIASES,
  keywords: ['json-to-pojo', 'json-to-pydantic'],
  // The JSON may hold tokens or customer data: never in the recent files (spec § 3).
  recentFiles: false,
  page: lazy(() => import('./TypeConverterPage')),
};
