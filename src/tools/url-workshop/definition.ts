import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { URL_WORKSHOP_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const URL_WORKSHOP_ID = 'url-workshop';

export const urlWorkshop: ToolDefinition = {
  id: URL_WORKSHOP_ID,
  aliases: URL_WORKSHOP_ALIASES,
  keywords: [
    'query-string-builder',
    'utm-cleaner',
    'uri parser',
    'url builder',
    'tracking parameters',
  ],
  // An address pasted here may carry a token or a session: nothing is kept.
  recentFiles: false,
  page: lazy(() => import('./UrlWorkshopPage')),
};
