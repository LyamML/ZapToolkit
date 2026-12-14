import { lazy } from 'react';

import type { ToolDefinition } from '../../app/registry/ToolRegistry';
import { SEMVER_ALIASES } from './aliases';

/** Id of the tool in the registry and the catalogue: one favourite for every alias. */
export const SEMVER_ID = 'semver';

export const semver: ToolDefinition = {
  id: SEMVER_ID,
  aliases: SEMVER_ALIASES,
  keywords: ['semantic versioning', 'semver.org', 'version range', 'package version', 'changelog'],
  // Versions are no secret, but there is no file to remember: nothing is kept.
  recentFiles: false,
  page: lazy(() => import('./SemverPage')),
};
