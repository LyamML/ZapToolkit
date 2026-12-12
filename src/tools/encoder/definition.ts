import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { ENCODER_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const ENCODER_ID = 'encoder';

export const encoder: ToolDefinition = {
  id: ENCODER_ID,
  aliases: ENCODER_ALIASES,
  keywords: [
    'btoa',
    'atob',
    'base64url',
    'data uri',
    'percent encoding',
    'urlencode',
    '&amp;',
    'U+',
    '\\u',
    'utf-8 bytes',
  ],
  // Tokens, passwords and headers are often pasted here: neither the text nor a file ever
  // goes into the recent files (spec 2.1, postconditions).
  recentFiles: false,
  page: lazy(() => import('./EncoderPage')),
};
