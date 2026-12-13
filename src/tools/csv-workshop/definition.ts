import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { CSV_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const CSV_WORKSHOP_ID = 'csv-workshop';

export const csvWorkshop: ToolDefinition = {
  id: CSV_WORKSHOP_ID,
  aliases: CSV_ALIASES,
  // The aliases of lots 2 and 3, found by the search until their page exists.
  keywords: ['csv-cleaner', 'csv-duplicates', 'csv-split-column', 'csv-merge-columns', 'csv-chart'],
  // Customer or staff files: never in the recent files (spec § 2.1, question 14).
  recentFiles: false,
  page: lazy(() => import('./CsvWorkshopPage')),
};
