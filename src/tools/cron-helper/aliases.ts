import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { CRON_MODES, type CronMode } from './CronHelperSession';

/** An alias whose preset is a mode of the tool, checked by the compiler. */
export type CronAlias = ToolAlias & { readonly preset: CronMode };

/** The entry points of the tool: one page, reading a line or building one (D-025). */
export const CRON_ALIASES = [
  {
    slug: 'cron-helper',
    path: '/dates-and-times/cron',
    title: { en: 'Read a cron expression', fr: 'Lire une expression cron' },
    description: {
      en: 'A cron line in plain words, field by field, and its next runs in your time zone.',
      fr: 'Une ligne cron en clair, champ par champ, et ses prochains passages dans ton fuseau horaire.',
    },
    preset: 'read',
    keywords: ['crontab', 'cron explain', 'crontab guru', 'next run', 'expliquer cron'],
  },
  {
    slug: 'cron-generator',
    path: '/dates-and-times/cron/build',
    title: { en: 'Build a cron expression', fr: 'Construire une expression cron' },
    description: {
      en: 'Pick the minutes, hours, days and months: the cron line is written for you.',
      fr: 'Choisis les minutes, heures, jours et mois\u00a0: la ligne cron est écrite pour toi.',
    },
    preset: 'build',
    keywords: ['cron builder', 'crontab generator', 'générateur cron', 'planifier une tâche'],
  },
] as const satisfies readonly CronAlias[];

export function modeOf(preset: string): CronMode {
  return (CRON_MODES as readonly string[]).includes(preset) ? (preset as CronMode) : 'read';
}

export function pathOf(mode: CronMode): string {
  return CRON_ALIASES.find((alias) => alias.preset === mode)?.path ?? CRON_ALIASES[0].path;
}
