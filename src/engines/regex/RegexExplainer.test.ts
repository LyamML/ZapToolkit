import { explainRegex, type ExplainToken } from './RegexExplainer';
import { captureGroupsOf } from './RegexGroups';

/** Each token as `depth source kind`, with the details of its node. */
function lines(source: string, flags = ''): string[] {
  return explainRegex(source, flags).map((token: ExplainToken) => {
    const { kind, ...details } = token.node;
    const extra = Object.keys(details).length === 0 ? '' : ` ${JSON.stringify(details)}`;
    return `${String(token.depth)} ${source.slice(token.start, token.end)} ${kind}${extra}`;
  });
}

describe('explainRegex', () => {
  it('reads plain text as one piece, and anchors and boundaries apart', () => {
    expect(lines('^ab\\.c$')).toEqual([
      '0 ^ start {"multiline":false}',
      '0 ab\\.c literal {"text":"ab.c"}',
      '0 $ end {"multiline":false}',
    ]);
    expect(lines('\\bcat\\B', 'm')).toEqual([
      '0 \\b word-boundary',
      '0 cat literal {"text":"cat"}',
      '0 \\B not-word-boundary',
    ]);
  });

  it('splits the last character off a run when a quantifier follows it', () => {
    expect(lines('abc+?')).toEqual([
      '0 ab literal {"text":"ab"}',
      '0 c literal {"text":"c"}',
      '0 +? quantifier {"min":1,"max":null,"lazy":true}',
    ]);
    expect(lines('x{2}y{3,}z{1,4}w*v?')).toEqual([
      '0 x literal {"text":"x"}',
      '0 {2} quantifier {"min":2,"max":2,"lazy":false}',
      '0 y literal {"text":"y"}',
      '0 {3,} quantifier {"min":3,"max":null,"lazy":false}',
      '0 z literal {"text":"z"}',
      '0 {1,4} quantifier {"min":1,"max":4,"lazy":false}',
      '0 w literal {"text":"w"}',
      '0 * quantifier {"min":0,"max":null,"lazy":false}',
      '0 v literal {"text":"v"}',
      '0 ? quantifier {"min":0,"max":1,"lazy":false}',
    ]);
  });

  it('reads a brace that is no quantifier as text, without u', () => {
    expect(lines('a{,2}')).toEqual(['0 a{,2} literal {"text":"a{,2}"}']);
  });

  it('nests the content of groups, numbered and named as the engine numbers them', () => {
    expect(lines('(?<y>\\d{4})(?:-(\\d\\d))+|(?=a)(?!b)(?<=c)(?<!d)(?i-m:e)')).toEqual([
      '0 (?<y> group {"group":"capture","number":1,"name":"y"}',
      '1 \\d class-escape {"class":"digit"}',
      '1 {4} quantifier {"min":4,"max":4,"lazy":false}',
      '0 (?: group {"group":"non-capture"}',
      '1 - literal {"text":"-"}',
      '1 ( group {"group":"capture","number":2}',
      '2 \\d class-escape {"class":"digit"}',
      '2 \\d class-escape {"class":"digit"}',
      '0 + quantifier {"min":1,"max":null,"lazy":false}',
      '0 | alternation',
      '0 (?= group {"group":"lookahead"}',
      '1 a literal {"text":"a"}',
      '0 (?! group {"group":"negative-lookahead"}',
      '1 b literal {"text":"b"}',
      '0 (?<= group {"group":"lookbehind"}',
      '1 c literal {"text":"c"}',
      '0 (?<! group {"group":"negative-lookbehind"}',
      '1 d literal {"text":"d"}',
      '0 (?i-m: group {"group":"modifiers","add":"i","remove":"m"}',
      '1 e literal {"text":"e"}',
    ]);
  });

  it('tells the dot and the anchors by their flags', () => {
    expect(lines('^.$', 'ms')).toEqual([
      '0 ^ start {"multiline":true}',
      '0 . any {"dotAll":true}',
      '0 $ end {"multiline":true}',
    ]);
  });

  it('reads escapes: classes, special characters, code points and properties', () => {
    expect(
      lines(
        '\\D\\w\\W\\s\\S\\n\\r\\t\\v\\f\\0\\cJ\\x41\\u00e9\\u{1F600}\\p{L}\\P{Script=Greek}',
        'u',
      ),
    ).toEqual([
      '0 \\D class-escape {"class":"not-digit"}',
      '0 \\w class-escape {"class":"word"}',
      '0 \\W class-escape {"class":"not-word"}',
      '0 \\s class-escape {"class":"space"}',
      '0 \\S class-escape {"class":"not-space"}',
      '0 \\n special {"name":"newline","code":10}',
      '0 \\r special {"name":"carriage-return","code":13}',
      '0 \\t special {"name":"tab","code":9}',
      '0 \\v special {"name":"vertical-tab","code":11}',
      '0 \\f special {"name":"form-feed","code":12}',
      '0 \\0 special {"name":"null","code":0}',
      '0 \\cJ special {"name":"control","code":10}',
      '0 \\x41 code-point {"char":"A","code":65}',
      '0 \\u00e9 code-point {"char":"é","code":233}',
      '0 \\u{1F600} code-point {"char":"😀","code":128512}',
      '0 \\p{L} property {"negated":false,"property":"L"}',
      '0 \\P{Script=Greek} property {"negated":true,"property":"Script=Greek"}',
    ]);
  });

  it('reads back-references by number and by name, and old octal escapes without u', () => {
    expect(lines('(a)\\1(?<n>b)\\k<n>')).toEqual([
      '0 ( group {"group":"capture","number":1}',
      '1 a literal {"text":"a"}',
      '0 \\1 backreference {"number":1}',
      '0 (?<n> group {"group":"capture","number":2,"name":"n"}',
      '1 b literal {"text":"b"}',
      '0 \\k<n> backreference {"name":"n"}',
    ]);
    expect(lines('\\101\\8')).toEqual([
      '0 \\101 code-point {"char":"A","code":65}',
      '0 \\8 literal {"text":"8"}',
    ]);
    expect(lines('\\k<n>')).toEqual(['0 \\k<n> literal {"text":"k<n>"}']);
    expect(lines('\\c1')).toEqual(['0 \\c1 literal {"text":"\\\\c1"}']);
  });

  it('lists what a character class takes', () => {
    expect(lines('[^a-z0-9_\\d.]')).toEqual([
      '0 [^a-z0-9_\\d.] class {"negated":true,"items":[{"kind":"range","from":"a","to":"z"},{"kind":"range","from":"0","to":"9"},{"kind":"char","char":"_"},{"kind":"class-escape","class":"digit"},{"kind":"char","char":"."}]}',
    ]);
    expect(lines('[\\w-]+[\\b\\n\\p{L}\\x41-\\x43]', 'u')).toEqual([
      '0 [\\w-] class {"negated":false,"items":[{"kind":"class-escape","class":"word"},{"kind":"char","char":"-"}]}',
      '0 + quantifier {"min":1,"max":null,"lazy":false}',
      '0 [\\b\\n\\p{L}\\x41-\\x43] class {"negated":false,"items":[{"kind":"special","name":"backspace","code":8},{"kind":"special","name":"newline","code":10},{"kind":"property","negated":false,"property":"L"},{"kind":"range","from":"A","to":"C"}]}',
    ]);
    expect(lines('[]a[^]')).toEqual([
      '0 [] class {"negated":false,"items":[]}',
      '0 a literal {"text":"a"}',
      '0 [^] class {"negated":true,"items":[]}',
    ]);
  });

  it('reads a set of the v flag as one class, nested sets included', () => {
    expect(lines('[\\p{L}--[a-z]]x', 'v')).toEqual([
      '0 [\\p{L}--[a-z]] class {"negated":false,"items":null}',
      '0 x literal {"text":"x"}',
    ]);
  });

  it('keeps an emoji whole with u, as the engine reads it', () => {
    expect(lines('😀+', 'u')).toEqual([
      '0 😀 literal {"text":"😀"}',
      '0 + quantifier {"min":1,"max":null,"lazy":false}',
    ]);
  });

  it('covers every character of the pattern, once', () => {
    const source = String.raw`^(?<user>[\w.+-]+)@(?:[a-z\d-]+\.)+[a-z]{2,}$|\b(\d)\1?\u{41}`;
    const tokens = explainRegex(source, 'giu');
    const covered = tokens.map((token) => source.slice(token.start, token.end)).join('');
    // Only the closing parentheses are left out: the depth shows where a group ends.
    expect(covered).toBe(source.replace(/(?<!\\)\)/g, ''));
  });
});

describe('captureGroupsOf', () => {
  it.each([
    ['(a)(b)', ''],
    ['\\((a)\\)', ''],
    ['[(](a)[)]', ''],
    ['(?:a)(?=b)(?!c)(?<=d)(?<!e)(f)', ''],
    ['(?<x>a)|(?<x>b)', ''],
    ['[[a]--[b]](c)', 'v'],
    ['[\\]](a)', ''],
    ['(?i:(a))', ''],
    ['((a)(?<n>(b)))', 'u'],
  ])('counts the groups of /%s/%s as the engine does', (source, flags) => {
    const native = new RegExp(`${source}|`, flags).exec('')?.length ?? 0;
    expect(captureGroupsOf(source, flags)).toHaveLength(native - 1);
  });

  it('reads names written with Unicode escapes', () => {
    expect(captureGroupsOf('(?<\\u0061b>x)', '')).toEqual([{ number: 1, name: 'ab' }]);
  });
});

describe('explainRegex on any pattern', () => {
  const PIECES = [
    'a',
    'é',
    '😀',
    '.',
    '^',
    '$',
    '|',
    '(',
    ')',
    '(?:',
    '(?=',
    '(?<!',
    '(?<n>',
    '(?i:',
    '[',
    ']',
    '^',
    '-',
    '*',
    '+',
    '?',
    '{2}',
    '{1,',
    '}',
    '\\',
    'd',
    'b',
    'k<n>',
    '1',
    '0',
    'u{41}',
    'x4',
    'p{L}',
    'c',
    '/',
  ];

  it('reads every valid pattern to its end, in order, leaving out closing parentheses only', () => {
    let seed = 42;
    const next = (): number => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed;
    };
    let tried = 0;
    while (tried < 3000) {
      const source = Array.from(
        { length: 1 + (next() % 8) },
        () => PIECES[next() % PIECES.length],
      ).join('');
      const flags = ['', 'u', 'v', 'ms'][next() % 4] ?? '';
      let valid = true;
      try {
        new RegExp(source, flags);
      } catch {
        valid = false;
      }
      if (!valid) continue;
      tried += 1;
      const tokens = explainRegex(source, flags);
      let at = 0;
      for (const token of tokens) {
        expect(token.start, source).toBeGreaterThanOrEqual(at);
        expect(token.end, source).toBeGreaterThan(token.start);
        expect(source.slice(at, token.start).replaceAll(')', ''), `${source} /${flags}`).toBe('');
        at = token.end;
      }
      expect(at, source).toBeLessThanOrEqual(source.length);
      expect(source.slice(at).replaceAll(')', ''), `${source} /${flags}`).toBe('');
    }
  });
});
