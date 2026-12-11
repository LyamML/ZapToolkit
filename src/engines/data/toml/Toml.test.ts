import { parse as parseToml } from 'smol-toml';

import { printJson } from '../../json/JsonPrinter';
import { DataError } from '../DataError';
import { DATA_LIMITS } from '../DataLimits';
import { DEFAULT_WRITE_OPTIONS, type TomlWriteOptions } from '../DataOptions';
import { JsonDataReader } from '../json/JsonDataReader';
import { floatText, TomlReader } from './TomlReader';
import { scanToml } from './TomlScan';
import { tomlString, TomlWriter } from './TomlWriter';

function failure(run: () => unknown): DataError {
  try {
    run();
  } catch (error) {
    if (error instanceof DataError) return error;
    throw error;
  }
  throw new Error('Expected a DataError');
}

const read = (text: string) => new TomlReader().read(text);
const toJson = (text: string) => printJson(read(text).tree);
const json = (text: string) => new JsonDataReader().read(text).tree;
const write = (text: string, options: Partial<TomlWriteOptions> = {}) =>
  new TomlWriter().write(json(text), { ...DEFAULT_WRITE_OPTIONS.toml, ...options });

describe('TomlReader', () => {
  it('reads tables, arrays of tables and values', () => {
    expect(
      toJson(
        'title = "Zap"\n[owner]\nname = "LyamML"\n[[tools]]\nid = 1\n[[tools]]\nid = 2\ntags = ["a", "b"]\n',
      ),
    ).toBe(
      '{"title":"Zap","owner":{"name":"LyamML"},"tools":[{"id":1},{"id":2,"tags":["a","b"]}]}',
    );
  });

  it('keeps integers exact and floats as floats (spec § 2.2)', () => {
    expect(
      toJson(
        'a = 12345678901234567890\nb = 9223372036854775807\nc = 1.0\nd = 3.14\ne = -0.0\nf = 5e+22\ng = 0x1F\n',
      ),
    ).toBe(
      '{"a":12345678901234567890,"b":9223372036854775807,"c":1.0,"d":3.14,"e":-0.0,"f":5e+22,"g":31}',
    );
  });

  it('reads dates as ISO texts and inf, nan as text, and says so', () => {
    const result = read('d = 1979-05-27T07:32:00Z\nl = 1979-05-27\ni = inf\nm = -inf\nn = nan\n');
    expect(printJson(result.tree)).toBe(
      '{"d":"1979-05-27T07:32:00Z","l":"1979-05-27","i":"inf","m":"-inf","n":"nan"}',
    );
    expect(result.losses).toEqual([
      { kind: 'toml-datetime-as-text', count: 2 },
      { kind: 'non-finite-number', count: 3, items: ['inf', '-inf', 'nan'] },
    ]);
  });

  it('counts the comments it drops', () => {
    expect(read('# one\na = "#not" # two\n').losses).toEqual([
      { kind: 'comments-dropped', count: 2 },
    ]);
  });

  it('gives the place of a fault, and of a key defined twice (E2, A8)', () => {
    expect(failure(() => read('a = 1\na = 2\n')).details).toEqual({
      reason: 'toml-duplicate-key',
      position: { line: 2, column: 1 },
    });
    expect(failure(() => read('x = "open\n')).details).toMatchObject({
      reason: 'toml-syntax',
      position: { line: 1 },
    });
  });

  it('ends on the crafted inputs of past advisories (spec § 5)', () => {
    expect(failure(() => read('a=[1 #')).code).toBe('invalid-source');
    const comments = '# c\n'.repeat(10_000) + 'a = 1\n';
    expect(printJson(read(comments).tree)).toBe('{"a":1}');
    expect(failure(() => read('a = ' + '['.repeat(200) + ']'.repeat(200))).code).toBe('too-deep');
    expect(failure(() => read('a = ' + '{ b = '.repeat(129) + '1' + ' }'.repeat(129))).code).toBe(
      'too-deep',
    );
  });

  it('refuses dotted keys deeper than the limit', () => {
    const key = Array.from({ length: 130 }, () => 'k').join('.');
    expect(failure(() => read(`${key} = 1\n`)).code).toBe('too-deep');
  });

  it('keeps __proto__ as an ordinary key (spec § 5)', () => {
    expect(toJson('"__proto__" = 1\n[constructor]\nx = 2\n')).toBe(
      '{"__proto__":1,"constructor":{"x":2}}',
    );
    expect(({} as Record<string, unknown>)['x']).toBeUndefined();
  });
});

describe('TomlWriter', () => {
  it('writes plain keys, then tables, then arrays of tables', () => {
    const result = write(
      '{"a":{"b":1,"c":{"d":true}},"t":"x","tools":[{"id":1,"n":{"k":2}},{"id":2}],"e":{},"f":[]}',
    );
    expect(result.text).toBe(
      [
        't = "x"',
        'e = {}',
        'f = []',
        '',
        '[a]',
        'b = 1',
        '',
        '[a.c]',
        'd = true',
        '',
        '[[tools]]',
        'id = 1',
        '',
        '[tools.n]',
        'k = 2',
        '',
        '[[tools]]',
        'id = 2',
        '',
      ].join('\n'),
    );
    expect(parseToml(result.text)).toBeTruthy();
  });

  it('writes mixed arrays inline, with inline tables', () => {
    expect(write('{"m":[1,"a",{"b":[2.5,{"c":"d"}]},[]]}').text).toBe(
      'm = [1, "a", { b = [2.5, { c = "d" }] }, []]\n',
    );
  });

  it('quotes keys that are not bare, and escapes strings (spec § 5)', () => {
    expect(
      write(
        '{"a b":"q\\"\\\\","é":"\\u202e\\u0007\\n","ok-key_1":"\\u{1f600}"}'.replace(
          '\\u{1f600}',
          '😀',
        ),
      ).text,
    ).toBe('"a b" = "q\\"\\\\"\n"é" = "\\u202e\\u0007\\n"\nok-key_1 = "😀"\n');
    expect(tomlString('\u{e0001}')).toBe('"\\U000e0001"');
  });

  it('drops null from objects and says so, or refuses it', () => {
    const result = write('{"a":null,"b":{"c":null,"d":1},"e":{"f":{"g":null}}}');
    expect(result.text).toBe('\n[b]\nd = 1\n\n[e.f]\n'.slice(1));
    expect(result.losses).toEqual([
      { kind: 'toml-null-dropped', count: 3, where: ['a', 'b.c', 'e.f.g'] },
    ]);
    expect(write('{"m":[{"x":{"y":null}},1]}').losses).toEqual([
      { kind: 'toml-null-dropped', count: 1, where: ['m[0].x.y'] },
    ]);
    expect(failure(() => write('{"a":null}', { nulls: 'error' })).details).toEqual({ path: 'a' });
  });

  it('refuses null in an array, a root that is not an object, and integers past 64 bits (E8, E9)', () => {
    expect(failure(() => write('{"tags":["a","b",null]}')).details).toEqual({ path: 'tags[2]' });
    expect(failure(() => write('[1]')).code).toBe('toml-root');
    expect(failure(() => write('{"big":9223372036854775808}')).details).toEqual({
      path: 'big',
      unrepresentable: 'integer-range',
    });
    expect(write('{"max":9223372036854775807,"min":-9223372036854775808,"f":1e400}').text).toBe(
      'max = 9223372036854775807\nmin = -9223372036854775808\nf = 1e400\n',
    );
  });

  it('writes CRLF, and stops at the output limit', () => {
    expect(write('{"a":1,"b":{"c":2}}', { lineEnding: 'crlf' }).text).toBe(
      'a = 1\r\n\r\n[b]\r\nc = 2\r\n',
    );
    const writer = new TomlWriter({ ...DATA_LIMITS, maxOutputBytes: 5 });
    expect(
      failure(() => writer.write(json('{"a":"long text"}'), DEFAULT_WRITE_OPTIONS.toml)).code,
    ).toBe('output-too-large');
  });

  it('round-trips through smol-toml and back', () => {
    const source =
      '{"title":"données","n":9123456789012345678,"f":1.5,' +
      '"nested":{"a.b":{"c":[1,2]},"list":[{"x":"y"},{"x":"z","deep":{"k":true}}]},"":"empty key"}';
    const text = write(source).text;
    expect(text).toContain('n = 9123456789012345678');
    expect(printJson(read(text).tree)).toBe(
      '{"title":"données","n":9123456789012345678,"f":1.5,"":"empty key","nested":{"a.b":{"c":[1,2]},"list":[{"x":"y"},{"x":"z","deep":{"k":true}}]}}',
    );
  });
});

describe('TOML helpers', () => {
  it('floatText keeps floats as floats', () => {
    expect(floatText(1)).toBe('1.0');
    expect(floatText(-0)).toBe('-0.0');
    expect(floatText(0.1)).toBe('0.1');
    expect(floatText(1e21)).toBe('1e+21');
  });

  it('scanToml skips strings of every kind', () => {
    expect(
      scanToml('a = """x # [ "" """ # c\nb = \'[#\'\nc = \'\'\'[\'\'\'\nd = "\\"[" # e\n'),
    ).toMatchObject({
      comments: 2,
      depth: 0,
    });
    expect(scanToml('a = "open\n[[t]]').depth).toBe(2);
  });
});

describe('TOML, review fixes', () => {
  it('keeps dates and times as written', () => {
    const result = read(
      'a = 1979-05-27T00:32:00.999999-07:00\nb = 07:32:00\nc = 1979-05-27 07:32:00Z\nd = [1979-05-27]\n',
    );
    expect(printJson(result.tree)).toBe(
      '{"a":"1979-05-27T00:32:00.999999-07:00","b":"07:32:00","c":"1979-05-27 07:32:00Z","d":["1979-05-27"]}',
    );
    expect(result.losses).toEqual([{ kind: 'toml-datetime-as-text', count: 4 }]);
  });

  it('falls back to the ISO form when one value was written two ways', () => {
    expect(toJson('a = 07:32:00\nb = 07:32:00.000\n')).toBe(
      '{"a":"07:32:00.000","b":"07:32:00.000"}',
    );
  });

  it('keeps floats exact, as written', () => {
    expect(
      toJson('h = 0.1234567890123456789012\ni = 1.0e400\nj = 1_000.5\nk = +3.5e+2\nl = "1.5"\n'),
    ).toBe('{"h":0.1234567890123456789012,"i":1.0e400,"j":1000.5,"k":3.5e+2,"l":"1.5"}');
    expect(toJson('a = 2.5\nb = 2.50\n')).toBe('{"a":2.5,"b":2.5}');
  });

  it('reports plain keys moved before tables', () => {
    const result = write('{"t":{"x":1},"a":1,"u":{"v":{"w":1},"z":2}}');
    expect(result.text).toBe('a = 1\n\n[t]\nx = 1\n\n[u]\nz = 2\n\n[u.v]\nw = 1\n');
    expect(result.losses).toEqual([{ kind: 'toml-key-order', count: 2, where: ['u'] }]);
    expect(write('{"a":1,"t":{"x":1}}').losses).toEqual([]);
  });

  it('reports a number TOML reads as infinite', () => {
    expect(write('{"a":1e400}').losses).toEqual([
      { kind: 'number-too-large', count: 1, items: ['1e400'] },
    ]);
  });

  it('refuses a lone surrogate (E9)', () => {
    expect(failure(() => write('{"a":{"b":"x\\ud800"}}')).details).toEqual({
      path: 'a.b',
      unrepresentable: 'toml-character',
      character: 'U+D800',
    });
  });
});
