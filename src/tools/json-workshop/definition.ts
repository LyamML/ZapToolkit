import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { JSON_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const JSON_WORKSHOP_ID = 'json-workshop';

export const jsonWorkshop: ToolDefinition = {
  id: JSON_WORKSHOP_ID,
  aliases: JSON_ALIASES,
  keywords: ['jsonpath', 'interface', 'json-schema-validate', 'json-schema-to-example'],
  // A JSON may hold tokens or customer data: never in the recent files (D-053 § 5).
  recentFiles: false,
  page: lazy(() => import('./JsonWorkshopPage')),
};
