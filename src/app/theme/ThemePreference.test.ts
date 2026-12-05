import { ThemePreference } from './ThemePreference';

function system(dark: boolean): { matches: boolean } {
  return { matches: dark };
}

describe('ThemePreference', () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset['theme'];
  });

  it('follows the system setting until the user chooses', () => {
    expect(new ThemePreference(window.localStorage, system(false)).current()).toBe('light');
    expect(new ThemePreference(window.localStorage, system(true)).current()).toBe('dark');
  });

  it('remembers the choice made with the button', () => {
    new ThemePreference(window.localStorage, system(false)).toggle();

    expect(new ThemePreference(window.localStorage, system(false)).current()).toBe('dark');
  });

  it('switches back and forth', () => {
    const theme = new ThemePreference(window.localStorage, system(true));

    expect(theme.toggle()).toBe('light');
    expect(theme.toggle()).toBe('dark');
  });

  it('marks the page with the saved choice only', () => {
    const theme = new ThemePreference(window.localStorage, system(false));
    theme.apply(document.documentElement);
    expect(document.documentElement.dataset['theme']).toBeUndefined();

    theme.toggle();
    theme.apply(document.documentElement);
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });

  it('goes back to the system theme on reset', () => {
    const theme = new ThemePreference(window.localStorage, system(false));
    theme.toggle();

    theme.reset();
    theme.apply(document.documentElement);

    expect(theme.current()).toBe('light');
    expect(window.localStorage.getItem('zap.theme')).toBeNull();
    expect(document.documentElement.dataset['theme']).toBeUndefined();
  });

  it('ignores an unknown saved value', () => {
    window.localStorage.setItem('zap.theme', 'purple');

    expect(new ThemePreference(window.localStorage, system(false)).current()).toBe('light');
  });

  it('keeps the choice for the visit when storage is blocked', () => {
    const blocked = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
    } as unknown as Storage;
    const theme = new ThemePreference(blocked, system(false));

    theme.toggle();

    expect(theme.current()).toBe('dark');
  });
});
