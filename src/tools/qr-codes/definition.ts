import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { QR_ALIASES } from './aliases';

export const qrCodes: ToolDefinition = {
  id: 'qr-codes',
  aliases: QR_ALIASES,
  keywords: ['email-qr', 'sms-qr', 'event-qr', 'phone-qr', 'url-qr'],
  page: lazy(() => import('./QrCodesPage')),
};
