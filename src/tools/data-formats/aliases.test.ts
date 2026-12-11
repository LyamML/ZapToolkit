import { describe, expect, it } from 'vitest';

import { isPairAllowed } from '../../engines/data/DataFormat';
import { DATA_ALIASES, presetOf, presetWrite } from './aliases';

describe('data format aliases', () => {
  it('has unique slugs and paths under /data/convert', () => {
    const slugs = DATA_ALIASES.map((alias) => alias.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const alias of DATA_ALIASES) {
      expect(alias.path.startsWith('/data/convert')).toBe(true);
    }
  });

  it('only presets pairs the tool allows', () => {
    for (const alias of DATA_ALIASES) {
      const preset = presetOf(alias.preset);
      expect(preset).toBeDefined();
      if (preset !== undefined) expect(isPairAllowed(preset.from, preset.to)).toBe(true);
    }
  });

  it('refuses an unknown or impossible preset', () => {
    expect(presetOf(undefined)).toBeUndefined();
    expect(presetOf('csv:nope')).toBeUndefined();
    expect(presetOf('json:json')).toBeUndefined();
  });

  it('writes the delimiter converter with a semicolon', () => {
    expect(presetWrite('csv:csv')?.csv?.delimiter).toBe(';');
    expect(presetWrite('csv:json')).toBeUndefined();
  });
});
