import type { ToolAlias } from '../../app/registry/ToolRegistry';

/**
 * What an alias chooses: only the line put first (spec § 1). `auto` follows the field: the
 * full date first for a timestamp, the timestamps first for a date.
 */
export const DATE_PRESETS = ['auto', 'unix', 'iso', 'relative'] as const;
export type DatePreset = (typeof DATE_PRESETS)[number];

/** An alias whose preset is one of the list: a typo does not build. */
export type DateAlias = ToolAlias & { readonly preset: DatePreset };

export function presetOf(preset: string): DatePreset {
  return (DATE_PRESETS as readonly string[]).includes(preset) ? (preset as DatePreset) : 'auto';
}

/** The entry points (spec § 1): one page; the address never carries the text. */
export const DATE_ALIASES = [
  {
    slug: 'date-converter',
    path: '/dates-and-times/convert',
    title: { en: 'Date converter', fr: 'Convertisseur de dates' },
    description: {
      en: 'Timestamps, ISO 8601 and dates in words, both ways.',
      fr: 'Timestamp, ISO 8601 et dates en clair, dans les deux sens.',
    },
    preset: 'auto',
  },
  {
    slug: 'timestamp-converter',
    path: '/dates-and-times/convert/timestamp',
    title: { en: 'Timestamp converter', fr: 'Convertir un timestamp' },
    description: {
      en: 'Turn a timestamp into a date, its unit guessed from the digits.',
      fr: 'Change un timestamp en date, l’unité devinée au nombre de chiffres.',
    },
    preset: 'auto',
  },
  {
    slug: 'unix-timestamp',
    path: '/dates-and-times/convert/unix-timestamp',
    title: { en: 'Unix timestamp', fr: 'Timestamp Unix' },
    description: {
      en: 'The Unix timestamp of a date, in seconds or milliseconds.',
      fr: 'Le timestamp Unix d’une date, en secondes ou en millisecondes.',
    },
    preset: 'unix',
  },
  {
    slug: 'iso-8601-formatter',
    path: '/dates-and-times/convert/iso-8601',
    title: { en: 'ISO 8601 date', fr: 'Date ISO 8601' },
    description: {
      en: 'Write a date in ISO 8601, in UTC or with its offset.',
      fr: 'Écris une date en ISO 8601, en UTC ou avec son décalage.',
    },
    preset: 'iso',
  },
  {
    slug: 'relative-time',
    path: '/dates-and-times/convert/relative-time',
    title: { en: 'Relative time', fr: 'Date relative' },
    description: {
      en: 'How long ago or how far ahead a date is, and the date of “in 2 weeks”.',
      fr: 'Il y a combien de temps, ou dans combien, et la date de «\u00a0dans 2 semaines\u00a0».',
    },
    preset: 'relative',
  },
] as const satisfies readonly DateAlias[];
