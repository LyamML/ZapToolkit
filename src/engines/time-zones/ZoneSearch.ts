import type { DateLocale } from '../dates/Reading';
import { ZoneNames } from '../dates/zones/ZoneNames';
import { TIME_ZONE_LIMITS } from './TimeZoneLimits';

export interface ZoneResult {
  readonly zone: string;
  /** « Londres », « New York ». */
  readonly city: string;
  /** « Royaume-Uni »: none for UTC, or where the browser does not tell. */
  readonly country: string | undefined;
}

/** How a query matches, best (lowest) first. */
const Match = {
  City: 0,
  CityStart: 1,
  CityWord: 2,
  CityPart: 3,
  Id: 4,
  Country: 5,
  CountryPart: 6,
} as const;
type Match = (typeof Match)[keyof typeof Match];

/** The ISO regions, `AA` to `ZZ`: the ones that exist have zones. */
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

interface ZonesOfRegion {
  timeZones?: readonly string[];
  getTimeZones?: () => readonly string[];
}

/**
 * Finds the zones to add, by town or country, in English and French. Towns come from
 * `ZoneNames`; countries from the browser (`Intl.Locale`, `Intl.DisplayNames`), where it
 * can tell which zones a region has.
 */
export class ZoneSearch {
  private readonly regionNames = new Map<DateLocale, Intl.DisplayNames | undefined>();

  /** `regionsOf` gives the ISO regions of a zone, as `FR`. */
  constructor(
    private readonly zones: readonly string[],
    private readonly regionsOf: (zone: string) => readonly string[],
  ) {}

  static forBrowser(): ZoneSearch {
    const zones = ZoneNames.all();
    const known = new Set(zones);
    const regions = new Map<string, string[]>();
    for (const first of LETTERS) {
      for (const second of LETTERS) {
        const region = `${first}${second}`;
        for (const zone of zonesOf(region)) {
          const current = ZoneNames.current(zone);
          if (known.has(current)) regions.set(current, [...(regions.get(current) ?? []), region]);
        }
      }
    }
    return new ZoneSearch(zones, (zone) => regions.get(ZoneNames.current(zone)) ?? []);
  }

  /** The zones that answer `query`, at most `maxResults`, best match first. */
  find(query: string, locale: DateLocale): readonly ZoneResult[] {
    const wanted = ZoneNames.fold(query);
    if (wanted === '') return [];
    const idWanted = wanted.replace(/ /g, '_');
    const scored: { result: ZoneResult; match: Match; major: boolean }[] = [];
    for (const zone of this.zones) {
      const country = this.countriesOf(zone, locale);
      const match = this.matchOf(zone, wanted, idWanted, country);
      if (match === undefined) continue;
      scored.push({
        match,
        major: ZoneNames.isMajor(zone),
        result: { zone, city: ZoneNames.cityOf(zone, locale), country: country[0] },
      });
    }
    scored.sort(
      (a, b) =>
        a.match - b.match ||
        Number(b.major) - Number(a.major) ||
        a.result.city.localeCompare(b.result.city, locale),
    );
    return scored.slice(0, TIME_ZONE_LIMITS.maxResults).map(({ result }) => result);
  }

  private matchOf(
    zone: string,
    wanted: string,
    idWanted: string,
    countries: readonly string[],
  ): Match | undefined {
    const towns = ZoneNames.namesOf(zone).map((name) => ZoneNames.fold(name));
    if (towns.includes(wanted)) return Match.City;
    if (towns.some((name) => name.startsWith(wanted))) return Match.CityStart;
    if (towns.some((name) => name.split(' ').some((word) => word.startsWith(wanted)))) {
      return Match.CityWord;
    }
    if (towns.some((name) => name.includes(wanted))) return Match.CityPart;
    if (ZoneNames.current(zone).toLowerCase().includes(idWanted)) return Match.Id;
    const names = countries.map((name) => ZoneNames.fold(name));
    if (names.includes(wanted)) return Match.Country;
    if (names.some((name) => name.includes(wanted))) return Match.CountryPart;
    return undefined;
  }

  /** The names of the countries of a zone, in both languages: either one finds it. */
  private countriesOf(zone: string, locale: DateLocale): readonly string[] {
    const regions = this.regionsOf(zone);
    const own = this.namesIn(locale);
    const other = this.namesIn(locale === 'en' ? 'fr' : 'en');
    const names = regions.map((region) => own?.of(region) ?? region);
    const others = regions.map((region) => other?.of(region) ?? region);
    return [...names, ...others.filter((name) => !names.includes(name))];
  }

  private namesIn(locale: DateLocale): Intl.DisplayNames | undefined {
    if (!this.regionNames.has(locale)) {
      this.regionNames.set(locale, new Intl.DisplayNames(locale, { type: 'region' }));
    }
    return this.regionNames.get(locale);
  }
}

/** The zones of a region: a method in recent browsers, a getter in the first ones. */
function zonesOf(region: string): readonly string[] {
  try {
    const locale = new Intl.Locale(`und-${region}`) as unknown as ZonesOfRegion;
    return locale.getTimeZones?.() ?? locale.timeZones ?? [];
  } catch {
    return [];
  }
}
