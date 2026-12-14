import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { CASE_CONVERTER_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const CASE_CONVERTER_ID = 'case-converter';

export const caseConverter: ToolDefinition = {
  id: CASE_CONVERTER_ID,
  aliases: CASE_CONVERTER_ALIASES,
  keywords: ['camelcase', 'snake_case', 'kebab-case', 'title case', 'sentence case', 'majuscules'],
  // Nothing the tool makes is a file: it never goes into the recent files.
  recentFiles: false,
  page: lazy(() => import('./CaseConverterPage')),
};
