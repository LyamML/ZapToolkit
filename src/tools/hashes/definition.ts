import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { HASHES_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const HASHES_ID = 'hashes';

export const hashes: ToolDefinition = {
  id: HASHES_ID,
  aliases: HASHES_ALIASES,
  keywords: ['sha-384', 'sri', 'subresource integrity', 'hmac-sha256', 'digest'],
  // A text hashed here may be a password, and an HMAC key is a secret: nothing is kept.
  recentFiles: false,
  page: lazy(() => import('./HashesPage')),
};
