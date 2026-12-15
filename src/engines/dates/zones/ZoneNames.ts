import { own } from '../input/DateWords';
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
  'Asia/Kolkata': 'Kolkata',
  'Asia/Kathmandu': { en: 'Kathmandu', fr: 'Katmandou' },
  'Asia/Ho_Chi_Minh': { en: 'Ho Chi Minh City', fr: 'Hô Chi Minh-Ville' },
  'Africa/Kinshasa': 'Kinshasa',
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

/**
 * Zones renamed by IANA that browsers still list under their old name (ICU): shown and
 * kept under the current one. Keys in lower case.
 */
const RENAMED: Readonly<Record<string, string>> = {
  'asia/calcutta': 'Asia/Kolkata',
  'europe/kiev': 'Europe/Kyiv',
  'america/buenos_aires': 'America/Argentina/Buenos_Aires',
  'asia/katmandu': 'Asia/Kathmandu',
  'asia/saigon': 'Asia/Ho_Chi_Minh',
  'asia/rangoon': 'Asia/Yangon',
  'atlantic/faeroe': 'Atlantic/Faroe',
  'america/godthab': 'America/Nuuk',
  'africa/asmera': 'Africa/Asmara',
  'america/indianapolis': 'America/Indiana/Indianapolis',
};

/** Zones the browser does not list but people look for: Montréal shares Toronto's clock. */
const ADDED: readonly string[] = ['America/Montreal'];

/** Other names a town is searched by: its old name, a city on the same clock. */
const ALSO: Readonly<Record<string, readonly string[]>> = {
  'Asia/Kolkata': ['Calcutta', 'Mumbai', 'Bombay', 'New Delhi', 'Delhi'],
  'Europe/Kyiv': ['Kiev'],
  'Europe/Zurich': ['Genève', 'Geneva', 'Lausanne'],
  'Asia/Kathmandu': ['Katmandu'],
  'Asia/Ho_Chi_Minh': ['Saigon'],
};

export const ZoneNames = {
  /** The zone's current IANA name: `Asia/Calcutta` → `Asia/Kolkata`. */
  current(zone: string): string {
    return own(RENAMED, zone.toLowerCase()) ?? zone;
  },

  /** « Paris », « New York », « Londres ». */
  cityOf(zone: string, locale: DateLocale): string {
    const named = ZoneNames.current(zone);
    const known = own(NAMES, named);
    if (known !== undefined) return typeof known === 'string' ? known : known[locale];
    const last = named.split('/').pop() ?? named;
    return last.replace(/_/g, ' ');
  },

  /** Every name a town goes by: in English, in French, and the other towns on its clock. */
  namesOf(zone: string): readonly string[] {
    const named = ZoneNames.current(zone);
    return [
      ZoneNames.cityOf(named, 'en'),
      ZoneNames.cityOf(named, 'fr'),
      ...(own(ALSO, named) ?? []),
    ];
  },

  /** Whether the zone is a large city the table knows: first among those of a country. */
  isMajor(zone: string): boolean {
    return own(NAMES, ZoneNames.current(zone)) !== undefined;
  },

  /** A name without accents, case, hyphens or a trailing « (…) »: what searches compare. */
  fold(text: string): string {
    return foldName(text);
  },

  /** The zones a user can add: the browser's list under current names, UTC included. */
  all(): readonly string[] {
    const listed =
      typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
    const zones = new Set(['UTC', ...listed.map((zone) => ZoneNames.current(zone))]);
    if (listed.length > 0) for (const zone of ADDED) zones.add(zone);
    return [...zones].sort((a, b) => (a === 'UTC' ? -1 : b === 'UTC' ? 1 : a.localeCompare(b)));
  },

  /**
   * The zone a typed name points to: the IANA name, old or current (any case), or a town
   * of the table or of the IANA names, in either language. Nothing when none or several
   * match.
   */
  find(typed: string, zones: readonly string[]): string | undefined {
    const wanted = foldName(typed);
    if (wanted === '') return undefined;
    const id = ZoneNames.current(typed.trim().replace(/\s+/g, '_')).toLowerCase();
    const byId = zones.find((zone) => ZoneNames.current(zone).toLowerCase() === id);
    if (byId !== undefined) return ZoneNames.current(byId);
    const byCity = zones.filter((zone) => {
      return ZoneNames.namesOf(zone).some((name) => foldName(name) === wanted);
    });
    return byCity.length === 1 ? ZoneNames.current(byCity[0] ?? '') : undefined;
  },
};

function foldName(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[-\u2019']/g, ' ')
    .replace(/\s*\(.*\)\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}
