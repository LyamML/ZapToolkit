import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { PDF_REDACT_ID, REDACT_ALIASES } from './aliases';

export const pdfRedact: ToolDefinition = {
  id: PDF_REDACT_ID,
  aliases: REDACT_ALIASES,
  keywords: [
    'caviarder',
    'masquer',
    'anonymiser',
    'noircir',
    'censurer',
    'effacer-definitivement',
    'rgpd',
    'pdf-redact',
    'redact',
    'black-out',
  ],
  // A redacted document is sensitive by nature: neither its name nor a copy is kept (D-059).
  recentFiles: false,
  page: lazy(() => import('./PdfRedactPage')),
};
