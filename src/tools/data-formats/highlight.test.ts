import { describe, expect, it } from 'vitest';

import { DATA_FORMATS } from '../../engines/data/DataFormat';
import { highlighterOf } from './highlight';

describe('data format highlighting', () => {
  it('keeps the text of every format, line by line', () => {
    const text = 'a,b\n1,2\n[t]\nk: v\n<x a="1">t</x>';
    for (const format of DATA_FORMATS) {
      const lines = highlighterOf(format)(text);
      expect(lines.map((tokens) => tokens.map((t) => t.text).join(''))).toEqual(text.split('\n'));
    }
  });

  it('marks the header of a CSV as keys', () => {
    expect(highlighterOf('csv')('name,age\nx,1')[0]?.[0]).toEqual({ kind: 'key', text: 'name' });
  });

  it('leaves a very long line plain, against slow patterns', () => {
    const line = `${'a: '.repeat(2_000)}b`;
    expect(highlighterOf('yaml')(line)[0]).toEqual([{ kind: 'plain', text: line }]);
  });
});
