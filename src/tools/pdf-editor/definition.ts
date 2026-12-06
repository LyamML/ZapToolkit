import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { EDITOR_ALIASES, PDF_EDITOR_ID } from './aliases';

export const pdfEditor: ToolDefinition = {
  id: PDF_EDITOR_ID,
  aliases: EDITOR_ALIASES,
  keywords: [
    'editer',
    'modifier',
    'corriger',
    'signer',
    'signature',
    'remplir',
    'formulaire',
    'annoter',
    'surligner',
    'commenter',
    'aplatir',
    'blanc-correcteur',
    'pdf-editor',
    'pdf-edit',
  ],
  page: lazy(() => import('./PdfEditorPage')),
};
