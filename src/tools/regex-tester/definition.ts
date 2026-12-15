import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { REGEX_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const REGEX_TESTER_ID = 'regex-tester';

export const regexTester: ToolDefinition = {
  id: REGEX_TESTER_ID,
  aliases: REGEX_ALIASES,
  keywords: ['regex', 'regexp', 'regular expression', 'expression régulière', 'pattern', 'motif'],
  // The text tested may be private: nothing of this tool goes into the recent files.
  recentFiles: false,
  page: lazy(() => import('./RegexTesterPage')),
};
