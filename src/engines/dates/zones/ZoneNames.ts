import type { DateLocale } from '../Reading';

/**
 * Town names of the time zones (spec § 2.4): `Intl.DisplayNames` has none for zones.
 * French towns and territories first, then the large cities people ask for; any other
 * zone is named after the last part of its IANA name (`America/New_York` → New York).
 * A name the same in both languages is written once.
 */
const NAMES: Readonly<Record<string, string | { readonly en: string; readonly fr: string }>> = {
  UTC: 'UTC',
  'Europe/Paris': 'Paris',
  'America/Martinique': 'Martinique',
  'America/Guadeloupe': 'Guadeloupe',
  'America/Cayenne': { en: 'French Guiana', fr: 'Guyane' },
  'Indian/Reunion': { en: 'Réunion', fr: 'La Réunion' },
  'Indian/Mayotte': 'Mayotte',
  'Pacific/Noumea': { en: 'Noumea', fr: 'Nouméa' },
  'Pacific/Tahiti': 'Tahiti',
  'Pacific/Marquesas': { en: 'Marquesas Islands', fr: 'Marquises' },
  'Pacific/Wallis': { en: 'Wallis and Futuna', fr: 'Wallis-et-Futuna' },
  'America/Miquelon': { en: 'Saint Pierre and Miquelon', fr: 'Saint-Pierre-et-Miquelon' },
  'America/St_Barthelemy': { en: 'Saint Barthélemy', fr: 'Saint-Barthélemy' },
  'America/Marigot': { en: 'Saint Martin', fr: 'Saint-Martin' },
  'Indian/Kerguelen': 'Kerguelen',
  'Europe/London': { en: 'London', fr: 'Londres' },
  'Europe/Brussels': { en: 'Brussels', fr: 'Bruxelles' },
  'Europe/Luxembourg': 'Luxembourg',
  'Europe/Zurich': 'Zurich',
  'Europe/Monaco': 'Monaco',
  'Europe/Berlin': 'Berlin',
  'Europe/Madrid': 'Madrid',
  'Europe/Lisbon': { en: 'Lisbon', fr: 'Lisbonne' },
  'Europe/Rome': 'Rome',
  'Europe/Amsterdam': 'Amsterdam',
  'Europe/Vienna': { en: 'Vienna', fr: 'Vienne' },
  'Europe/Warsaw': { en: 'Warsaw', fr: 'Varsovie' },
  'Europe/Prague': 'Prague',
  'Europe/Athens': { en: 'Athens', fr: 'Athènes' },
  'Europe/Copenhagen': { en: 'Copenhagen', fr: 'Copenhague' },
  'Europe/Stockholm': 'Stockholm',
  'Europe/Helsinki': 'Helsinki',
  'Europe/Dublin': 'Dublin',
  'Europe/Bucharest': { en: 'Bucharest', fr: 'Bucarest' },
  'Europe/Istanbul': 'Istanbul',
  'Europe/Kyiv': 'Kyiv',
  'Europe/Moscow': { en: 'Moscow', fr: 'Moscou' },
  'Africa/Algiers': { en: 'Algiers', fr: 'Alger' },
  'Africa/Casablanca': 'Casablanca',
  'Africa/Tunis': 'Tunis',
  'Africa/Dakar': 'Dakar',
  'Africa/Abidjan': 'Abidjan',
  'Africa/Cairo': { en: 'Cairo', fr: 'Le Caire' },
  'Africa/Johannesburg': 'Johannesburg',
  'Africa/Lagos': 'Lagos',
  'Asia/Dubai': { en: 'Dubai', fr: 'Dubaï' },
  'Asia/Kolkata': { en: 'Kolkata', fr: 'Calcutta' },
  'Asia/Shanghai': 'Shanghai',
  'Asia/Hong_Kong': 'Hong Kong',
  'Asia/Singapore': { en: 'Singapore', fr: 'Singapour' },
  'Asia/Tokyo': 'Tokyo',
  'Asia/Seoul': { en: 'Seoul', fr: 'Séoul' },
  'Asia/Bangkok': 'Bangkok',
  'Asia/Jerusalem': { en: 'Jerusalem', fr: 'Jérusalem' },
  'Australia/Sydney': 'Sydney',
  'Pacific/Auckland': 'Auckland',
  'America/New_York': 'New York',
  'America/Chicago': 'Chicago',
  'America/Denver': 'Denver',
  'America/Los_Angeles': 'Los Angeles',
  'America/Toronto': 'Toronto',
  'America/Montreal': { en: 'Montreal', fr: 'Montréal' },
  'America/Mexico_City': 'Mexico',
  'America/Sao_Paulo': 'São Paulo',
  'America/Argentina/Buenos_Aires': 'Buenos Aires',
};

export const ZoneNames = {
  /** « Paris », « New York », « Londres ». */
  cityOf(zone: string, locale: DateLocale): string {
    const known = NAMES[zone];
    if (known !== undefined) return typeof known === 'string' ? known : known[locale];
    const last = zone.split('/').pop() ?? zone;
    return last.replace(/_/g, ' ');
  },

  /** The zones a user can add: the browser's list, UTC included. */
  all(): readonly string[] {
    const listed =
      typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
    return listed.includes('UTC') ? listed : ['UTC', ...listed];
  },

  /**
   * The zone a typed name points to: the IANA name (any case), or a town of the table or
   * of the IANA names, in either language. Nothing when none or several match.
   */
  find(typed: string, zones: readonly string[]): string | undefined {
    const wanted = foldName(typed);
    if (wanted === '') return undefined;
    const byId = zones.find((zone) => zone.toLowerCase() === wanted.replace(/ /g, '_'));
    if (byId !== undefined) return byId;
    const byCity = zones.filter((zone) =>
      (['en', 'fr'] as const).some((locale) => foldName(ZoneNames.cityOf(zone, locale)) === wanted),
    );
    return byCity.length === 1 ? byCity[0] : undefined;
  },
};

function foldName(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s*\(.*\)\s*$/, '')
    .trim();
}
