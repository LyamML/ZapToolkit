import { ZoneNames } from './ZoneNames';

describe('ZoneNames (spec 2.4)', () => {
  it('names zones after their town, in the language of the page', () => {
    expect(ZoneNames.cityOf('Europe/Paris', 'fr')).toBe('Paris');
    expect(ZoneNames.cityOf('Europe/London', 'fr')).toBe('Londres');
    expect(ZoneNames.cityOf('Europe/London', 'en')).toBe('London');
    expect(ZoneNames.cityOf('Indian/Reunion', 'fr')).toBe('La Réunion');
    expect(ZoneNames.cityOf('UTC', 'fr')).toBe('UTC');
  });

  it('falls back on the last part of the IANA name', () => {
    expect(ZoneNames.cityOf('America/Port_of_Spain', 'fr')).toBe('Port of Spain');
    expect(ZoneNames.cityOf('Etc', 'en')).toBe('Etc');
  });

  it('lists the zones of the browser, UTC included', () => {
    const zones = ZoneNames.all();
    expect(zones).toContain('UTC');
    expect(zones).toContain('Europe/Paris');
    const supported = Intl.supportedValuesOf;
    try {
      Object.defineProperty(Intl, 'supportedValuesOf', { value: undefined, configurable: true });
      expect(ZoneNames.all()).toEqual(['UTC']);
    } finally {
      Object.defineProperty(Intl, 'supportedValuesOf', { value: supported, configurable: true });
    }
  });

  it('finds a zone by IANA name or town, in either language', () => {
    const zones = ['UTC', 'Europe/Paris', 'Europe/London', 'America/New_York', 'Asia/Tokyo'];
    expect(ZoneNames.find('america/new_york', zones)).toBe('America/New_York');
    expect(ZoneNames.find('New York', zones)).toBe('America/New_York');
    expect(ZoneNames.find('londres', zones)).toBe('Europe/London');
    expect(ZoneNames.find('London', zones)).toBe('Europe/London');
    expect(ZoneNames.find('Tokyo (Asia/Tokyo)', zones)).toBe('Asia/Tokyo');
    expect(ZoneNames.find('utc', zones)).toBe('UTC');
    expect(ZoneNames.find('Atlantis', zones)).toBeUndefined();
    expect(ZoneNames.find('  ', zones)).toBeUndefined();
    expect(ZoneNames.find('Paris', ['Europe/Paris', 'Other/Paris'])).toBeUndefined();
  });

  it('finds renamed zones under their current name, in both languages (review, 4)', () => {
    const zones = ZoneNames.all();
    expect(zones).toContain('Asia/Kolkata');
    expect(zones).toContain('Europe/Kyiv');
    expect(zones).not.toContain('Asia/Calcutta');
    expect(zones).not.toContain('Europe/Kiev');
    for (const typed of ['Kyiv', 'Kiev', 'Europe/Kyiv', 'europe/kiev']) {
      expect(ZoneNames.find(typed, zones)).toBe('Europe/Kyiv');
    }
    for (const typed of ['Kolkata', 'Calcutta', 'Asia/Kolkata', 'Asia/Calcutta']) {
      expect(ZoneNames.find(typed, zones)).toBe('Asia/Kolkata');
    }
    expect(ZoneNames.find('Katmandou', zones) ?? ZoneNames.find('Kathmandu', zones)).toBe(
      'Asia/Kathmandu',
    );
    expect(ZoneNames.find('Buenos Aires', zones)).toBe('America/Argentina/Buenos_Aires');
    for (const locale of ['en', 'fr'] as const) {
      expect(ZoneNames.cityOf('Asia/Kolkata', locale)).toBe('Kolkata');
      expect(ZoneNames.cityOf('Asia/Calcutta', locale)).toBe('Kolkata');
      expect(ZoneNames.cityOf('Europe/Kiev', locale)).toBe('Kyiv');
    }
    expect(ZoneNames.current('Asia/Calcutta')).toBe('Asia/Kolkata');
    expect(ZoneNames.current('Europe/Paris')).toBe('Europe/Paris');
  });

  it('finds the large French-speaking cities (review, 4)', () => {
    const zones = ZoneNames.all();
    const cities: readonly (readonly [string, string, string])[] = [
      ['Montréal', 'America/Montreal', 'Montreal'],
      ['Bruxelles', 'Europe/Brussels', 'Brussels'],
      ['Genève', 'Europe/Zurich', 'Zurich'],
      ['Dakar', 'Africa/Dakar', 'Dakar'],
      ['Abidjan', 'Africa/Abidjan', 'Abidjan'],
      ['Casablanca', 'Africa/Casablanca', 'Casablanca'],
      ['Alger', 'Africa/Algiers', 'Algiers'],
      ['Tunis', 'Africa/Tunis', 'Tunis'],
      ['Kinshasa', 'Africa/Kinshasa', 'Kinshasa'],
    ];
    for (const [french, zone, english] of cities) {
      expect(ZoneNames.find(french, zones)).toBe(zone);
      expect(ZoneNames.find(english, zones)).toBe(zone);
    }
    expect(ZoneNames.cityOf('America/Montreal', 'fr')).toBe('Montréal');
    expect(ZoneNames.find('America/Port-au-Prince', zones)).toBe('America/Port-au-Prince');
    expect(ZoneNames.find('Port-au-Prince', zones)).toBe('America/Port-au-Prince');
  });

  it('reads no key of Object.prototype as a town', () => {
    expect(ZoneNames.cityOf('constructor', 'fr')).toBe('constructor');
  });

  it('lists every name of a town, and knows the large ones', () => {
    expect(ZoneNames.namesOf('Europe/London')).toEqual(['London', 'Londres']);
    expect(ZoneNames.namesOf('Asia/Calcutta')).toContain('Mumbai');
    expect(ZoneNames.isMajor('Europe/Paris')).toBe(true);
    expect(ZoneNames.isMajor('America/Adak')).toBe(false);
    expect(ZoneNames.fold('  Montréal (QC) ')).toBe('montreal');
    expect(ZoneNames.fold('Port-au-Prince')).toBe('port au prince');
  });
});
