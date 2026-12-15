import { compileRegex, problemOf, toggleFlag } from './RegexCompiler';

describe('compileRegex', () => {
  it('compiles a pattern with its flags', () => {
    const result = compileRegex('a(b)c', 'gi');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.regex.source).toBe('a(b)c');
      expect(result.regex.flags).toBe('gi');
    }
  });

  it('names the mistake of an invalid pattern, and keeps what the browser says', () => {
    const result = compileRegex('(ab', '');
    expect(result).toEqual({
      ok: false,
      problem: {
        code: 'unterminated-group',
        detail: 'Invalid regular expression: /(ab/: Unterminated group',
      },
    });
  });

  it.each([
    ['(ab', '', 'unterminated-group'],
    ['ab)', '', 'unmatched-paren'],
    ['a**', '', 'nothing-to-repeat'],
    ['+a', '', 'nothing-to-repeat'],
    ['[ab', '', 'unterminated-class'],
    ['[z-a]', '', 'class-range-order'],
    ['a{3,1}', '', 'quantifier-order'],
    ['a{2', 'u', 'incomplete-quantifier'],
    ['{', 'u', 'lone-bracket'],
    ['(?<1a>x)', '', 'bad-group-name'],
    ['(?<a>x)(?<a>y)', '', 'duplicate-group-name'],
    ['\\k<b>(?<a>x)', '', 'bad-reference'],
    ['\\q', 'u', 'bad-escape'],
    ['\\p{Foo}', 'u', 'bad-escape'],
    ['ab\\', '', 'trailing-backslash'],
    ['(?', '', 'bad-group'],
    ['(?ii:a)', '', 'bad-group'],
    ['[a&&&b]', 'v', 'bad-class'],
    ['(?<=a)+', 'u', 'nothing-to-repeat'],
  ])('reads /%s/%s as %s', (source, flags, code) => {
    const result = compileRegex(source, flags);
    expect(result.ok ? 'compiled' : result.problem.code).toBe(code);
  });

  it('refuses flags that do not exist, twice the same, or u with v', () => {
    expect(compileRegex('a', 'x')).toMatchObject({ ok: false, problem: { code: 'bad-flags' } });
    expect(compileRegex('a', 'gg')).toMatchObject({ ok: false, problem: { code: 'bad-flags' } });
    expect(compileRegex('a', 'uv')).toMatchObject({
      ok: false,
      problem: { code: 'unicode-flags' },
    });
  });

  it('compiles the newest syntax: v sets, modifiers, duplicate names in alternatives', () => {
    expect(compileRegex('[\\p{L}--[a-z]]', 'v').ok).toBe(true);
    expect(compileRegex('(?i:a)b', '').ok).toBe(true);
    expect(compileRegex('(?<y>\\d{4})-\\d\\d|\\d\\d-(?<y>\\d{4})', '').ok).toBe(true);
  });
});

describe('problemOf', () => {
  it('reads the messages of Firefox and Safari too', () => {
    expect(problemOf('unterminated parenthetical').code).toBe('unterminated-group');
    expect(problemOf('missing )').code).toBe('unterminated-group');
    expect(problemOf('unmatched ) in regular expression').code).toBe('unmatched-paren');
    expect(problemOf('unmatched parentheses').code).toBe('unmatched-paren');
    expect(problemOf('missing terminating ] for character class').code).toBe('unterminated-class');
    expect(problemOf('invalid range in character class').code).toBe('class-range-order');
    expect(problemOf('invalid group specifier name').code).toBe('bad-group-name');
    expect(problemOf('duplicate group specifier name').code).toBe('duplicate-group-name');
    expect(problemOf('invalid escaped character for Unicode pattern').code).toBe('bad-escape');
    expect(problemOf('raw brace is not allowed in regular expression with unicode flag').code).toBe(
      'lone-bracket',
    );
  });

  it('keeps an unknown message as a plain syntax problem', () => {
    expect(problemOf('Something new')).toEqual({ code: 'syntax', detail: 'Something new' });
  });
});

describe('toggleFlag', () => {
  it('adds or removes a flag, keeping the flags in their usual order', () => {
    expect(toggleFlag('i', 'g')).toBe('gi');
    expect(toggleFlag('gim', 'i')).toBe('gm');
    expect(toggleFlag('ys', 'd')).toBe('dsy');
  });

  it('drops u when v is set, and v when u is set: they cannot go together', () => {
    expect(toggleFlag('gu', 'v')).toBe('gv');
    expect(toggleFlag('gv', 'u')).toBe('gu');
  });
});
