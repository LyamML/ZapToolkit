import { describe, expect, it } from 'vitest';

import { catalog } from '../../app/catalog/catalogData';
import { TEXT_ANALYSIS_ALIASES, focusOf } from './aliases';
import { TEXT_ANALYSIS_ID } from './definition';

describe('text analysis aliases', () => {
  it('has the aliases of the catalogue, no more, no fewer', () => {
    const entry = catalog.findTool(TEXT_ANALYSIS_ID)?.tool;
    expect(TEXT_ANALYSIS_ALIASES.map((alias) => alias.slug).sort()).toEqual(
      [...(entry?.aliases ?? [])].sort(),
    );
  });

  it('knows its focuses, and refuses another', () => {
    expect(focusOf('time')).toBe('time');
    expect(() => focusOf('nope')).toThrow(RangeError);
  });
});
