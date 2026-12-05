import { isLocale, localeFromBrowser } from './Locale';

describe('isLocale', () => {
  it('accepts the languages of the site only', () => {
    expect(isLocale('en')).toBe(true);
    expect(isLocale('fr')).toBe(true);
    expect(isLocale('de')).toBe(false);
    expect(isLocale(null)).toBe(false);
  });
});

describe('localeFromBrowser', () => {
  it('speaks French to a French browser, whatever its region', () => {
    expect(localeFromBrowser(['fr-FR', 'en'])).toBe('fr');
    expect(localeFromBrowser(['fr-CA'])).toBe('fr');
    expect(localeFromBrowser(['FR'])).toBe('fr');
  });

  it('speaks English to an English browser', () => {
    expect(localeFromBrowser(['en-US', 'fr'])).toBe('en');
  });

  it('takes the first language of the list that the site speaks', () => {
    expect(localeFromBrowser(['de-DE', 'fr', 'en'])).toBe('fr');
  });

  it('falls back to English, the first language of the site (D-042)', () => {
    expect(localeFromBrowser(['de-DE', 'es'])).toBe('en');
    expect(localeFromBrowser([])).toBe('en');
  });
});
