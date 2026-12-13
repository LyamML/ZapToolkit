import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { PASSWORDS_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const PASSWORDS_ID = 'passwords';

export const passwords: ToolDefinition = {
  id: PASSWORDS_ID,
  aliases: PASSWORDS_ALIASES,
  keywords: ['strong-password', 'random-password', 'diceware', 'mot-de-passe-fort', 'code-secret'],
  // Nothing the tool makes is a file: it never goes into the recent files (spec § 2.1).
  recentFiles: false,
  page: lazy(() => import('./PasswordsPage')),
};
