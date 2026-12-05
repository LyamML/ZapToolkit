import { LocalePreference } from './LocalePreference';

describe('LocalePreference', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.lang = '';
  });

  it('follows the browser until the user chooses', () => {
    expect(new LocalePreference(window.localStorage, ['fr-FR']).current()).toBe('fr');
    expect(new LocalePreference(window.localStorage, ['en-GB']).current()).toBe('en');
  });

  it('remembers the language chosen in the menu', () => {
    new LocalePreference(window.localStorage, ['en-US']).choose('fr');

    expect(new LocalePreference(window.localStorage, ['en-US']).current()).toBe('fr');
  });

  it('ignores a saved value it does not know', () => {
    window.localStorage.setItem('zap.locale', 'klingon');

    expect(new LocalePreference(window.localStorage, ['fr']).current()).toBe('fr');
  });

  it('forgets the choice: the browser decides again', () => {
    const preference = new LocalePreference(window.localStorage, ['fr']);
    preference.choose('en');
    preference.reset();

    expect(preference.current()).toBe('fr');
    expect(new LocalePreference(window.localStorage, ['fr']).current()).toBe('fr');
  });

  it('gives the page its language, for screen readers and hyphenation', () => {
    const preference = new LocalePreference(window.localStorage, ['en']);
    preference.apply(document.documentElement);
    expect(document.documentElement.lang).toBe('en');

    preference.choose('fr');
    preference.apply(document.documentElement);
    expect(document.documentElement.lang).toBe('fr');
  });

  it('still switches when the browser refuses to store anything', () => {
    const blocked = {
      getItem: () => null,
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    } as unknown as Storage;
    const preference = new LocalePreference(blocked, ['en']);

    expect(preference.choose('fr')).toBe('fr');
    expect(preference.current()).toBe('fr');
    expect(() => {
      preference.reset();
    }).not.toThrow();
  });
});
