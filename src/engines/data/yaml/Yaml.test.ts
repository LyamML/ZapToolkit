import { parse as parseYaml } from 'yaml';

import { printJson } from '../../json/JsonPrinter';
import { DataError } from '../DataError';
import { DATA_LIMITS } from '../DataLimits';
import { DEFAULT_WRITE_OPTIONS, type YamlWriteOptions } from '../DataOptions';
import { JsonDataReader } from '../json/JsonDataReader';
import { jsonNumberText, YamlReader } from './YamlReader';
import { doubleQuoted, isPlainSafe, YamlWriter } from './YamlWriter';
import { timeLimit } from '../../../test-timing';

function failure(run: () => unknown): DataError {
  try {
    run();
  } catch (error) {
    if (error instanceof DataError) return error;
    throw error;
  }
  throw new Error('Expected a DataError');
}

const read = (text: string) => new YamlReader().read(text);
const toJson = (text: string) => printJson(read(text).tree);
const json = (text: string) => new JsonDataReader().read(text).tree;
const write = (text: string, options: Partial<YamlWriteOptions> = {}) =>
  new YamlWriter().write(json(text), { ...DEFAULT_WRITE_OPTIONS.yaml, ...options }).text;

describe('YamlReader', () => {
  it('reads mappings, lists and scalars of the core schema', () => {
    expect(toJson('a: 1\nb: [x, "y"]\nc: {d: null, e: true}\nf: ~\n')).toBe(
      '{"a":1,"b":["x","y"],"c":{"d":null,"e":true},"f":null}',
    );
  });

  it('keeps numbers exact: big integers, floats as JSON writes them (spec § 2.2)', () => {
    expect(
      toJson(
        'a: 12345678901234567890\nb: 1.0\nc: 0x1F\nd: 0o17\ne: +1.5\nf: .5\ng: -.5e3\nh: 1.\ni: 007\n',
      ),
    ).toBe(
      '{"a":12345678901234567890,"b":1.0,"c":31,"d":15,"e":1.5,"f":0.5,"g":-0.5e3,"h":1.0,"i":7}',
    );
  });

  it('reads .inf and .nan as text, and says so', () => {
    const result = read('a: .inf\nb: -.Inf\nc: .nan\n');
    expect(printJson(result.tree)).toBe('{"a":".inf","b":"-.Inf","c":".nan"}');
    expect(result.losses).toEqual([
      { kind: 'non-finite-number', count: 3, items: ['.inf', '-.Inf', '.nan'] },
    ]);
  });

  it('keeps yes, no, on, off as text (YAML 1.2) and notes them', () => {
    const result = read('a: yes\nb: No\nc: "on"\nd: off\n');
    expect(printJson(result.tree)).toBe('{"a":"yes","b":"No","c":"on","d":"off"}');
    expect(result.losses).toEqual([
      { kind: 'yaml-boolean-word', count: 3, items: ['yes', 'No', 'off'] },
    ]);
  });

  it('expands anchors, aliases and merge keys, explicit keys first (question 11)', () => {
    const result = read(
      [
        '# defaults',
        'base: &base {x: 1, y: 2}',
        'more: &more {y: 3, z: 4}',
        'one:',
        '  <<: *base',
        '  x: 10',
        'two:',
        '  <<: [*base, *more]',
        'copy: *base',
      ].join('\n'),
    );
    expect(printJson(result.tree)).toBe(
      '{"base":{"x":1,"y":2},"more":{"y":3,"z":4},"one":{"y":2,"x":10},"two":{"x":1,"y":2,"z":4},"copy":{"x":1,"y":2}}',
    );
    expect(result.losses).toEqual([
      { kind: 'yaml-anchors-expanded', count: 4 },
      { kind: 'comments-dropped', count: 1 },
    ]);
  });

  it('gathers several documents in an array, and says so', () => {
    const result = read('a: 1\n---\nb: 2\n---\n');
    expect(printJson(result.tree)).toBe('[{"a":1},{"b":2},null]');
    expect(result.losses).toEqual([{ kind: 'yaml-multi-document', count: 3 }]);
    expect(result.stats).toEqual({ documents: 3 });
  });

  it('reads a text of comments only as null', () => {
    expect(read('# nothing here\n').tree.kind).toBe('null');
  });

  it('reads tags other than the core ones as text, never as code', () => {
    const result = read(
      'a: !!binary aGVsbG8=\nb: !!js/function "function () { return 1 }"\nc: !custom x\nd: !!str 12\ne: !!set {k}\nf: !!timestamp 2001-12-14\n',
    );
    expect(printJson(result.tree)).toBe(
      '{"a":"aGVsbG8=","b":"function () { return 1 }","c":"x","d":"12","e":{"k":null},"f":"2001-12-14"}',
    );
    expect(result.losses).toEqual([
      {
        kind: 'yaml-custom-tag',
        count: 5,
        items: ['!!binary', '!!js/function', '!custom', '!!set', '!!timestamp'],
      },
    ]);
  });

  it('turns keys that are not text into text', () => {
    const result = read('1: one\ntrue: yes\n~: none\n');
    expect(printJson(result.tree)).toBe('{"1":"one","true":"yes","~":"none"}');
    expect(result.losses).toContainEqual({
      kind: 'yaml-nonstring-key',
      count: 3,
      items: ['1', 'true', '~'],
    });
  });

  it('refuses a key that is a list or a mapping (E9)', () => {
    expect(failure(() => read('? [a, b]\n: 1\n')).details).toMatchObject({
      reason: 'yaml-complex-key',
      position: { line: 1, column: 3 },
    });
  });

  it('refuses a key written twice, with its place (A8)', () => {
    expect(failure(() => read('a: 1\nb: 2\na: 3\n')).details).toEqual({
      reason: 'yaml-duplicate-key',
      position: { line: 3, column: 1 },
    });
  });

  it('gives the place of a syntax fault and of a tab used to indent (E2)', () => {
    expect(failure(() => read('a: [1, 2\nb: 3\n')).details).toMatchObject({
      reason: 'yaml-syntax',
    });
    expect(failure(() => read('a:\n\tb: 1\n')).details).toMatchObject({
      reason: 'yaml-tab-indent',
      position: { line: 2, column: 1 },
    });
    expect(failure(() => read('a: *missing\n')).details).toMatchObject({
      reason: 'yaml-syntax',
      position: { line: 1, column: 4 },
    });
    expect(failure(() => read('a: &s text\nb:\n  <<: *s\n')).details).toMatchObject({
      reason: 'yaml-syntax',
    });
  });

  it('stops a bomb of aliases, without a partial output (E6)', () => {
    const lines = ['a: &a ["x","x","x","x","x","x","x","x","x"]'];
    for (let level = 1; level < 10; level += 1) {
      const previous = String.fromCharCode(96 + level);
      const name = String.fromCharCode(97 + level);
      lines.push(
        `${name}: &${name} [${Array.from({ length: 9 }, () => `*${previous}`).join(',')}]`,
      );
    }
    const start = performance.now();
    expect(failure(() => read(lines.join('\n'))).code).toBe('alias-limit');
    expect(performance.now() - start).toBeLessThan(timeLimit(1_000));
  });

  it('refuses thousands of anchors before the parser slows down', () => {
    const text = Array.from({ length: 30_000 }, (_, i) => `- &a${String(i)} x`).join('\n');
    const start = performance.now();
    const error = failure(() => read(text));
    expect(error.code).toBe('anchor-limit');
    expect(error.details).toMatchObject({ limit: 1000 });
    expect(performance.now() - start).toBeLessThan(timeLimit(500));
  });

  it('does not take a & inside a word or an address for an anchor', () => {
    const text = Array.from({ length: 1500 }, (_, i) => `- http://x/?a=${String(i)}&b=2`).join(
      '\n',
    );
    expect(() => read(text)).not.toThrow();
  });

  it('stops an expansion that would pass the output limit', () => {
    const reader = new YamlReader({ ...DATA_LIMITS, maxOutputBytes: 200 });
    const text = `a: &a "${'x'.repeat(60)}"\nb: [*a, *a, *a, *a]\n`;
    expect(failure(() => reader.read(text)).code).toBe('alias-limit');
  });

  it('stops an alias that contains itself', () => {
    expect(failure(() => read('- &a [*a]\n')).code).toBe('alias-limit');
  });

  it('refuses nesting past 128 levels (E4), even very deep', () => {
    expect(failure(() => read('['.repeat(129) + ']'.repeat(129))).code).toBe('too-deep');
    expect(failure(() => read('['.repeat(20_000) + ']'.repeat(20_000))).code).toBe('too-deep');
    expect(() => read('['.repeat(128) + ']'.repeat(128))).not.toThrow();
  });

  it('keeps __proto__ as an ordinary key (spec § 5)', () => {
    const result = read('__proto__: {x: 1}\nconstructor: 2\nprototype: 3\n');
    expect(printJson(result.tree)).toBe('{"__proto__":{"x":1},"constructor":2,"prototype":3}');
    expect(({} as Record<string, unknown>)['x']).toBeUndefined();
  });

  it('counts the comments it drops', () => {
    expect(read('# one\n# two\na: 1 # three\n').losses).toEqual([
      { kind: 'comments-dropped', count: 3 },
    ]);
  });
});

describe('YamlWriter', () => {
  it('writes block mappings and indented lists', () => {
    expect(write('{"a":1,"b":[1,{"c":"x","d":[true,null]},[2,3]],"e":{"f":{}},"g":[]}')).toBe(
      [
        'a: 1',
        'b:',
        '  - 1',
        '  - c: x',
        '    d:',
        '      - true',
        '      - null',
        '  - - 2',
        '    - 3',
        'e:',
        '  f: {}',
        'g: []',
        '',
      ].join('\n'),
    );
  });

  it('indents with four spaces, sorts keys and writes CRLF', () => {
    expect(
      write('{"b":{"y":1,"x":2},"a":0}', { indent: 4, sortKeys: true, lineEnding: 'crlf' }),
    ).toBe('a: 0\r\nb:\r\n    x: 2\r\n    "y": 1\r\n');
  });

  it('quotes the texts that would read as something else', () => {
    expect(
      write(
        '["yes","No","123","null","~","1.5","","a: b","#x","- y","ok text","https://lyamml.fr"," pad","true"]',
      ),
    ).toBe(
      [
        '- "yes"',
        '- "No"',
        '- "123"',
        '- "null"',
        '- "~"',
        '- "1.5"',
        '- ""',
        '- "a: b"',
        '- "#x"',
        '- "- y"',
        '- ok text',
        '- https://lyamml.fr',
        '- " pad"',
        '- "true"',
        '',
      ].join('\n'),
    );
  });

  it('escapes hidden characters and quotes in double-quoted texts (spec § 5)', () => {
    expect(write('{"a\\u202e":"x\\u200by\\"\\\\","b":"\\u0007"}')).toBe(
      '"a\\u202e": "x\\u200by\\"\\\\"\nb: "\\u0007"\n',
    );
    expect(doubleQuoted('\u{1f600}\u{e0001}')).toBe('"\u{1f600}\\U000e0001"');
  });

  it('writes texts with line breaks as literal blocks, keeping the final breaks', () => {
    expect(
      write('{"a":"l1\\nl2","b":"l1\\n\\nl3\\n","c":"x\\n\\n","d":" lead\\nx","e":"a\\r\\nb"}'),
    ).toBe(
      [
        'a: |-',
        '  l1',
        '  l2',
        'b: |',
        '  l1',
        '',
        '  l3',
        'c: |+',
        '  x',
        '',
        'd: " lead\\nx"',
        'e: "a\\r\\nb"',
        '',
      ].join('\n'),
    );
  });

  it('folds long texts only when asked', () => {
    const long = Array.from({ length: 30 }, (_, index) => `word${String(index)}`).join(' ');
    const folded = write(JSON.stringify({ a: long }), { foldLongText: true });
    expect(folded.split('\n')[0]).toBe('a: >-');
    expect(folded.split('\n').every((line) => line.length <= 82)).toBe(true);
    expect(parseYaml(folded)).toEqual({ a: long });
    expect(write(JSON.stringify({ a: long }))).toBe(`a: ${long}\n`);
  });

  it('writes a plain root, an empty root, and a root text block', () => {
    expect(write('"x"')).toBe('x\n');
    expect(write('{}')).toBe('{}\n');
    expect(write('[]')).toBe('[]\n');
    expect(write('"a\\nb"')).toBe('|-\n  a\n  b\n');
  });

  it('writes numbers exactly as read', () => {
    expect(write('[1.0, 12345678901234567890, -0.5e10]')).toBe(
      '- 1.0\n- 12345678901234567890\n- -0.5e10\n',
    );
  });

  it('stops at the output limit (E13)', () => {
    const writer = new YamlWriter({ ...DATA_LIMITS, maxOutputBytes: 10 });
    expect(
      failure(() => writer.write(json('["aaaa","bbbb","cccc"]'), DEFAULT_WRITE_OPTIONS.yaml)).code,
    ).toBe('output-too-large');
  });

  it('round-trips through the yaml library, tricky values included', () => {
    const value = {
      text: 'données',
      tricky: [
        'yes',
        'no',
        '0123',
        '1e3',
        'null',
        ': x',
        '- a',
        'a #b',
        '{x}',
        '[y]',
        '*z',
        '&w',
        '!t',
        '%p',
        '@q',
        '`r',
        '|s',
        '>t',
        '"u',
        "'v",
        '?',
        ',',
        '',
      ],
      hidden: 'a\u{202e}b\u{200b}c\u{feff}d',
      multi: 'line 1\n  line 2\n\ttabbed\n',
      keys: { 'a b': 1, '1': 2, '': 3, 'x:y': 4, é: 5, __proto__x: 6 },
      nested: [[[]], [{}], [{ a: [{ b: 'c' }] }]],
    };
    const text = new YamlWriter().write(
      json(JSON.stringify(value)),
      DEFAULT_WRITE_OPTIONS.yaml,
    ).text;
    expect(parseYaml(text, { version: '1.1' })).toEqual(value);
    expect(parseYaml(text)).toEqual(value);
    expect(JSON.parse(printJson(read(text).tree))).toEqual(value);
  });
});

describe('YAML helpers', () => {
  it('isPlainSafe', () => {
    expect(isPlainSafe('Zap')).toBe(true);
    expect(isPlainSafe('a:')).toBe(false);
    expect(isPlainSafe('Yes')).toBe(false);
  });

  it('jsonNumberText refuses what is not a number', () => {
    expect(jsonNumberText('.')).toBeUndefined();
    expect(jsonNumberText('abc')).toBeUndefined();
    expect(jsonNumberText('-0')).toBe('-0');
  });
});

describe('YAML, review fixes', () => {
  const writeResult = (text: string) =>
    new YamlWriter().write(json(text), DEFAULT_WRITE_OPTIONS.yaml);

  it('refuses an alias bomb built of empty containers (spec E6)', () => {
    const source =
      `a: &a [${Array<string>(60_000).fill('[]').join(',')}]\n` +
      `b: [${Array<string>(99).fill('*a').join(',')}]\n`;
    const start = performance.now();
    expect(failure(() => read(source)).code).toBe('alias-limit');
    expect(performance.now() - start).toBeLessThan(timeLimit(5_000));
  });

  it('still reads a large list of empty containers written out', () => {
    const source = `[${Array<string>(100_000).fill('{}').join(',')}]`;
    expect(read(source).tree.kind).toBe('array');
  });

  it('writes texts full of line breaks in linear time', () => {
    const text = JSON.stringify(`a${'\n'.repeat(320_000)}b`);
    const start = performance.now();
    write(`{"t":${text}}`);
    write(`{"t":${JSON.stringify('\n'.repeat(320_000))}}`);
    expect(performance.now() - start).toBeLessThan(timeLimit(2_000));
  });

  it('writes keys past 1 024 characters as explicit keys the reader reads back', () => {
    const long = 'k'.repeat(1_500);
    const text = write(`{"${long}":{"x":1},"${long}b":[1],"s":2}`);
    expect(text).toContain(`? ${long}\n`);
    expect(printJson(read(text).tree)).toBe(`{"${long}":{"x":1},"${long}b":[1],"s":2}`);
  });

  it('keeps -0 as -0', () => {
    expect(toJson('a: -0\nb: +0\nc: -00\n')).toBe('{"a":-0,"b":0,"c":-0}');
  });

  it('reports a number YAML would read as infinite', () => {
    const result = writeResult('{"a":1e400,"b":[-1e999],"c":1e308}');
    expect(result.text).toBe('a: 1e400\nb:\n  - -1e999\nc: 1e308\n');
    expect(result.losses).toEqual([
      { kind: 'number-too-large', count: 2, items: ['1e400', '-1e999'] },
    ]);
  });
});
