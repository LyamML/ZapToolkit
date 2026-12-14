import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { JWT_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const JWT_ID = 'jwt';

export const jwt: ToolDefinition = {
  id: JWT_ID,
  aliases: JWT_ALIASES,
  keywords: ['jwt-inspect', 'jwt verify', 'id token', 'access token', 'oauth', 'oidc', 'exp'],
  // Tokens and keys are secrets: nothing of this tool ever goes into the recent files.
  recentFiles: false,
  page: lazy(() => import('./JwtPage')),
};
