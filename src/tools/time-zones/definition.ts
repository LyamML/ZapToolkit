import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { TIME_ZONE_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const TIME_ZONES_ID = 'time-zones';

export const timeZones: ToolDefinition = {
  id: TIME_ZONES_ID,
  aliases: TIME_ZONE_ALIASES,
  keywords: ['fuseau horaire', 'décalage horaire', 'utc', 'gmt', 'dst', 'heure d’été', 'iana'],
  // No file: nothing goes into the recent files.
  recentFiles: false,
  page: lazy(() => import('./TimeZonesPage')),
};
