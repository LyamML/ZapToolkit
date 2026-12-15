import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { TEXT_ANALYSIS_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const TEXT_ANALYSIS_ID = 'text-analysis';

export const textAnalysis: ToolDefinition = {
  id: TEXT_ANALYSIS_ID,
  aliases: TEXT_ANALYSIS_ALIASES,
  keywords: ['stop words', 'mots vides', 'word frequency', 'fréquence des mots', 'speech'],
  // The text may be a draft, a letter, anything private: nothing is kept.
  recentFiles: false,
  page: lazy(() => import('./TextAnalysisPage')),
};
