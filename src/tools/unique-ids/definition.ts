import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { UNIQUE_IDS_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const UNIQUE_IDS_ID = 'unique-ids';

export const uniqueIds: ToolDefinition = {
  id: UNIQUE_IDS_ID,
  aliases: UNIQUE_IDS_ALIASES,
  keywords: ['uuid', 'guid', 'ulid', 'nanoid', 'unique id', 'identifiant unique', 'cuid'],
  // Nothing the tool makes is a file: it never goes into the recent files.
  recentFiles: false,
  page: lazy(() => import('./UniqueIdsPage')),
};
