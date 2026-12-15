import { describe, expect, it } from 'vitest';

import { catalog } from '../../app/catalog/catalogData';
import { PRESET_IDS } from '../../engines/text-clean/presets';
import { TEXT_CLEANER_ALIASES, presetOf } from './aliases';
import { TEXT_CLEANER_ID } from './definition';

describe('text cleaner aliases', () => {
  it('has the aliases of the catalogue, no more, no fewer', () => {
    const entry = catalog.findTool(TEXT_CLEANER_ID)?.tool;
    expect(TEXT_CLEANER_ALIASES.map((alias) => alias.slug).sort()).toEqual(
      [...(entry?.aliases ?? [])].sort(),
    );
  });

  it('opens each preset by an alias', () => {
    expect(TEXT_CLEANER_ALIASES.map((alias) => alias.preset).sort()).toEqual(
      [...PRESET_IDS].sort(),
    );
  });

  it('knows its presets, and refuses another', () => {
    expect(presetOf('sort-lines')).toBe('sort-lines');
    expect(() => presetOf('nope')).toThrow(RangeError);
  });
});
