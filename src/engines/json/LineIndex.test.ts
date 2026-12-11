import { LineIndex, countLines } from './LineIndex';

describe('LineIndex', () => {
  const index = new LineIndex('{\n  "a": 1,\n  "b": 2\n}');

  it('gives line and column from 1', () => {
    expect(index.at(0)).toEqual({ line: 1, column: 1 });
    expect(index.at(4)).toEqual({ line: 2, column: 3 });
    expect(index.at(14)).toEqual({ line: 3, column: 3 });
  });

  it('clamps offsets outside the text', () => {
    expect(index.at(-5)).toEqual({ line: 1, column: 1 });
    expect(index.at(999)).toEqual({ line: 4, column: 2 });
  });

  it('counts lines and finds where each starts', () => {
    expect(index.lineCount).toBe(4);
    expect(index.startOf(2)).toBe(2);
    expect(index.startOf(99)).toBe(21);
    expect(index.startOf(0)).toBe(0);
  });
});

describe('countLines', () => {
  it('counts the lines like the index does', () => {
    for (const text of ['', 'a', 'a\n', '\n\n', 'a\nb\nc']) {
      expect(countLines(text)).toBe(new LineIndex(text).lineCount);
    }
  });
});
