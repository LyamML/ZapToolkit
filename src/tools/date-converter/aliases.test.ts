import { DATE_ALIASES, presetOf } from './aliases';
import { dateConverter } from './definition';

describe('date converter aliases', () => {
  it('lives under /dates-and-times/convert, one page for every alias', () => {
    expect(dateConverter.aliases).toBe(DATE_ALIASES);
    for (const alias of DATE_ALIASES) {
      expect(alias.path.startsWith('/dates-and-times/convert')).toBe(true);
    }
    expect(new Set(DATE_ALIASES.map((alias) => alias.path)).size).toBe(DATE_ALIASES.length);
  });

  it('falls back to auto for an unknown preset', () => {
    expect(presetOf('iso')).toBe('iso');
    expect(presetOf('nonsense')).toBe('auto');
  });

  it('keeps no recent file', () => {
    expect(dateConverter.recentFiles).toBe(false);
  });
});
