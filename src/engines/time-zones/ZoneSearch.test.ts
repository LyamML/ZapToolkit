import { ZoneNames } from '../dates/zones/ZoneNames';
import { ZoneSearch } from './ZoneSearch';

describe('ZoneSearch', () => {
  const search = ZoneSearch.forBrowser();

  function zones(query: string, locale: 'en' | 'fr' = 'en'): string[] {
    return search.find(query, locale).map((result) => result.zone);
  }

  it('finds a zone by its town, in English or in French, without accents or case', () => {
    expect(zones('london')).toEqual(['Europe/London']);
    expect(zones('Londres', 'fr')[0]).toBe('Europe/London');
    expect(zones('londres')[0]).toBe('Europe/London');
    expect(zones('sao paulo')[0]).toBe('America/Sao_Paulo');
    expect(zones('MONTREAL')[0]).toBe('America/Montreal');
    expect(zones('Kiev')[0]).toBe('Europe/Kyiv');
  });

  it('finds a zone by the start or a word of its name, the best match first', () => {
    // « New York », and Kolkata, which is also « New Delhi ».
    expect(zones('new')).toEqual(expect.arrayContaining(['America/New_York', 'Asia/Kolkata']));
    expect(zones('new york')[0]).toBe('America/New_York');
    expect(zones('york')).toContain('America/New_York');
    expect(zones('los')[0]).toBe('America/Los_Angeles');
  });

  it('finds a zone by its IANA name', () => {
    expect(zones('america/new_york')[0]).toBe('America/New_York');
    expect(zones('Asia/Tokyo')).toEqual(['Asia/Tokyo']);
    expect(zones('utc')[0]).toBe('UTC');
  });

  it('finds the zones of a country by its name in either language, large cities first', () => {
    expect(zones('japan')).toEqual(['Asia/Tokyo']);
    expect(zones('japon', 'fr')).toEqual(['Asia/Tokyo']);
    expect(zones('allemagne', 'fr')[0]).toBe('Europe/Berlin');
    expect(zones('germany')[0]).toBe('Europe/Berlin');
    const unitedStates = zones('united states');
    expect(unitedStates).toContain('America/New_York');
    expect(unitedStates[0]).toMatch(/^America\//);
    expect(zones('États-Unis', 'fr')).toContain('America/Chicago');
  });

  it('says the country of each result, in the language asked', () => {
    expect(search.find('paris', 'en')[0]).toMatchObject({
      zone: 'Europe/Paris',
      city: 'Paris',
      country: 'France',
    });
    expect(search.find('tokyo', 'fr')[0]).toMatchObject({ city: 'Tokyo', country: 'Japon' });
    expect(search.find('utc', 'en')[0]).toMatchObject({ zone: 'UTC', country: undefined });
  });

  it('lists at most eight zones, and none for nothing or for a stranger', () => {
    expect(zones('united states').length).toBeLessThanOrEqual(8);
    expect(zones('')).toEqual([]);
    expect(zones('   ')).toEqual([]);
    expect(zones('atlantis')).toEqual([]);
  });

  it('keeps to the towns when the browser cannot tell the zones of a country', () => {
    const noCountries = new ZoneSearch(ZoneNames.all(), () => []);
    expect(noCountries.find('japan', 'en')).toEqual([]);
    expect(noCountries.find('tokyo', 'en')[0]).toMatchObject({
      zone: 'Asia/Tokyo',
      country: undefined,
    });
  });
});
