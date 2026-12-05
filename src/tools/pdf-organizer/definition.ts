import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { ORGANIZER_ALIASES, PDF_ORGANIZER_ID } from './aliases';

export const pdfOrganizer: ToolDefinition = {
  id: PDF_ORGANIZER_ID,
  aliases: ORGANIZER_ALIASES,
  keywords: ['pdf-reorder', 'pdf-rotate', 'pdf-reverse', 'pdf-extract-odd-even'],
  page: lazy(() => import('./PdfOrganizerPage')),
};
