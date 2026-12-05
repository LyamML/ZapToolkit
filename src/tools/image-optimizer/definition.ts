import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { IMAGE_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const IMAGE_OPTIMIZER_ID = 'image-optimizer';

export const imageOptimizer: ToolDefinition = {
  id: IMAGE_OPTIMIZER_ID,
  aliases: IMAGE_ALIASES,
  // The batch is built in: these names lead to the main page (spec § 1).
  keywords: ['batch-resize', 'batch-convert', 'batch-compress', 'batch-images'],
  page: lazy(() => import('./ImageOptimizerPage')),
};
