import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { HTTP_STATUS_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue. */
export const HTTP_STATUS_ID = 'http-status';

export const httpStatus: ToolDefinition = {
  id: HTTP_STATUS_ID,
  aliases: HTTP_STATUS_ALIASES,
  keywords: ['404', 'status code', '301 vs 308', '401 vs 403', 'reason phrase', 'code http'],
  // A reference: it opens no file.
  recentFiles: false,
  page: lazy(() => import('./HttpStatusPage')),
};
