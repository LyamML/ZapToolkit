import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { QR_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const QR_CODES_ID = 'qr-codes';

export const qrCodes: ToolDefinition = {
  id: QR_CODES_ID,
  aliases: QR_ALIASES,
  keywords: ['email-qr', 'sms-qr', 'event-qr', 'phone-qr', 'url-qr'],
  page: lazy(() => import('./QrCodesPage')),
};
