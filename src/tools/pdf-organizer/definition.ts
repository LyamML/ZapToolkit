import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { ORGANIZER_ALIASES } from './aliases';

export const pdfOrganizer: ToolDefinition = {
  id: 'pdf-organizer',
  aliases: ORGANIZER_ALIASES,
  keywords: ['pdf-reorder', 'pdf-rotate', 'pdf-reverse', 'pdf-extract-odd-even'],
  page: lazy(() => import('./PdfOrganizerPage')),
};
