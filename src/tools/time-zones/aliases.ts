import type { ToolAlias } from '../../app/registry/ToolRegistry';

/** What an alias chooses: the page opens on now, or on a time to pick. */
export const TIME_ZONE_PRESETS = ['now', 'picked'] as const;
export type TimeZonesPreset = (typeof TIME_ZONE_PRESETS)[number];

/** An alias whose preset is one of the list: a typo does not build. */
export type TimeZonesAlias = ToolAlias & { readonly preset: TimeZonesPreset };

export function presetOf(preset: string): TimeZonesPreset {
  return (TIME_ZONE_PRESETS as readonly string[]).includes(preset)
    ? (preset as TimeZonesPreset)
    : 'now';
}

/** The entry points: one page, which opens on the clock or on a time to pick. */
export const TIME_ZONE_ALIASES = [
  {
    slug: 'time-zones',
    path: '/dates-and-times/time-zones',
    title: { en: 'Time zones', fr: 'Fuseaux horaires' },
    description: {
      en: 'What time it is elsewhere, to set a meeting.',
      fr: 'L’heure qu’il est ailleurs, pour caler une réunion.',
    },
    preset: 'now',
  },
  {
    slug: 'world-clock',
    path: '/dates-and-times/time-zones/world-clock',
    title: { en: 'World clock', fr: 'Horloge mondiale' },
    description: {
      en: 'The time now in the cities you follow, ticking.',
      fr: 'L’heure qu’il est dans les villes que tu suis, en direct.',
    },
    preset: 'now',
    keywords: ['horloge', 'heure dans le monde', 'world time'],
  },
  {
    slug: 'timezone-converter',
    path: '/dates-and-times/time-zones/converter',
    title: { en: 'Time zone converter', fr: 'Convertisseur de fuseaux horaires' },
    description: {
      en: 'Convert a date and time from one zone to the others.',
      fr: 'Convertis une date et une heure d’un fuseau vers les autres.',
    },
    preset: 'picked',
    keywords: ['décalage horaire', 'utc', 'gmt', 'heure d’été', 'dst'],
  },
  {
    slug: 'meeting-planner',
    path: '/dates-and-times/time-zones/meeting-planner',
    title: { en: 'Meeting planner', fr: 'Planificateur de réunion' },
    description: {
      en: 'Find an hour when everyone is at work, in every time zone.',
      fr: 'Trouve une heure où tout le monde travaille, dans tous les fuseaux.',
    },
    preset: 'picked',
    keywords: ['réunion', 'meeting', 'calendrier', 'heures de bureau'],
  },
] as const satisfies readonly TimeZonesAlias[];
