import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { CRON_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const CRON_HELPER_ID = 'cron-helper';

export const cronHelper: ToolDefinition = {
  id: CRON_HELPER_ID,
  aliases: CRON_ALIASES,
  keywords: ['crontab', 'cron job', 'schedule', 'tâche planifiée', 'quartz', 'systemd timer'],
  // A schedule is no secret, but there is no file to remember: nothing is kept.
  recentFiles: false,
  page: lazy(() => import('./CronHelperPage')),
};
