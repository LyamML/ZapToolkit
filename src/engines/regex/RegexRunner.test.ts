import { runRegex, type RunRequest } from './RegexRunner';

function run(change: Partial<RunRequest>) {
  const result = runRegex({ source: '', flags: '', text: '', replacement: '', ...change });
  if (!result.ok) throw new Error(result.problem.code);
  return result.run;
}

describe('runRegex', () => {
  it('finds every match with g, where it starts and ends', () => {
    const { matches, truncated } = run({ source: '\\d+', flags: 'g', text: 'a1 b22 c333' });
    expect(matches.map(({ index, end, text }) => [index, end, text])).toEqual([
      [1, 2, '1'],
      [4, 6, '22'],
      [8, 11, '333'],
    ]);
    expect(truncated).toBe(false);
  });

  it('finds only the first match without g, as exec does', () => {
    const { matches } = run({ source: '\\d+', text: 'a1 b22' });
    expect(matches.map((match) => match.text)).toEqual(['1']);
  });

  it('with y alone, matches only at the very start', () => {
    expect(run({ source: '\\d', flags: 'y', text: 'a1' }).matches).toEqual([]);
    expect(run({ source: '\\d', flags: 'y', text: '12a3' }).matches).toHaveLength(1);
    // With g too: one match after the other, up to the first gap.
    expect(run({ source: '\\d', flags: 'gy', text: '12a3' }).matches).toHaveLength(2);
  });

  it('gives every group its number, its name and its place; a group not taken has none', () => {
    const { matches } = run({
      source: '(?<year>\\d{4})-(\\d\\d)(?:-(?<day>\\d\\d))?',
      flags: 'g',
      text: 'On 2024-05-17 and 2025-01.',
    });
    expect(matches[0]?.groups).toEqual([
      { number: 1, name: 'year', text: '2024', index: 3, end: 7 },
      { number: 2, name: undefined, text: '05', index: 8, end: 10 },
      { number: 3, name: 'day', text: '17', index: 11, end: 13 },
    ]);
    expect(matches[1]?.groups[2]).toEqual({
      number: 3,
      name: 'day',
      text: undefined,
      index: undefined,
      end: undefined,
    });
  });

  it('names duplicate groups of different alternatives, and skips parentheses that are not groups', () => {
    const { matches } = run({
      source: '[(]\\((?<n>a)\\)|(?=b)(?<n>b)(?<!x)',
      text: 'b',
    });
    expect(matches[0]?.groups.map(({ number, name, text }) => [number, name, text])).toEqual([
      [1, 'n', undefined],
      [2, 'n', 'b'],
    ]);
  });

  it('steps over an empty match, by a whole character with u', () => {
    expect(run({ source: 'x*', flags: 'g', text: 'ab' }).matches.map((m) => m.index)).toEqual([
      0, 1, 2,
    ]);
    expect(run({ source: '', flags: 'gu', text: '😀' }).matches.map((m) => m.index)).toEqual([
      0, 2,
    ]);
  });

  it('stops at the limit of matches, and says so', () => {
    const result = run({ source: '.', flags: 'g', text: 'abcdef', limit: 4 });
    expect(result.matches).toHaveLength(4);
    expect(result.truncated).toBe(true);
  });

  it('replaces as String.replace does, with $1, $<name>, $& and $$', () => {
    expect(
      run({
        source: '(?<first>\\w+) (\\w+)',
        flags: 'g',
        text: 'Ada Lovelace, Alan Turing',
        replacement: '$2 $<first> ($&) $$',
      }).replaced,
    ).toBe('Lovelace Ada (Ada Lovelace) $, Turing Alan (Alan Turing) $');
    expect(run({ source: 'a', text: 'aaa', replacement: 'b' }).replaced).toBe('baa');
  });

  it('splits as String.split does, captured groups included', () => {
    expect(run({ source: '\\s*,\\s*', text: 'a , b,c' }).parts).toEqual(['a', 'b', 'c']);
    expect(run({ source: '(-)', text: '1-2' }).parts).toEqual(['1', '-', '2']);
  });

  it('gives the problem of an invalid pattern', () => {
    expect(runRegex({ source: '(', flags: '', text: 'a', replacement: '' })).toMatchObject({
      ok: false,
      problem: { code: 'unterminated-group' },
    });
  });
});
