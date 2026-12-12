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
});
