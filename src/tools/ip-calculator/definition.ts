import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { IP_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const IP_CALCULATOR_ID = 'ip-calculator';

export const ipCalculator: ToolDefinition = {
  id: IP_CALCULATOR_ID,
  aliases: IP_ALIASES,
  keywords: ['ip', 'ipv4', 'ipv6', 'subnet', 'sous-réseau', 'cidr', 'masque', 'réseau'],
  // Nothing the tool makes is a file: it never goes into the recent files.
  recentFiles: false,
  page: lazy(() => import('./IpCalculatorPage')),
};
