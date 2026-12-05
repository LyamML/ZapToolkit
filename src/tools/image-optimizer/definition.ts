import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { IMAGE_ALIASES } from './aliases';

export const imageOptimizer: ToolDefinition = {
  id: 'image-optimizer',
  aliases: IMAGE_ALIASES,
  // The batch is built in: these names lead to the main page (spec § 1).
  keywords: ['batch-resize', 'batch-convert', 'batch-compress', 'batch-images'],
  page: lazy(() => import('./ImageOptimizerPage')),
};
