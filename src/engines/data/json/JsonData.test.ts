import { printJson } from '../../json/JsonPrinter';
import { DataError } from '../DataError';
import { DATA_LIMITS } from '../DataLimits';
import { DEFAULT_WRITE_OPTIONS } from '../DataOptions';
import { JsonDataReader } from './JsonDataReader';
import { JsonDataWriter, JsonLinesWriter } from './JsonDataWriter';
import { JsonLinesReader } from './JsonLinesReader';

function failure(run: () => unknown): DataError {
  try {
    run();
  } catch (error) {
    if (error instanceof DataError) return error;
    throw error;
  }
  throw new Error('Expected a DataError');
}

const read = (text: string) => new JsonDataReader().read(text);
const readLines = (text: string) => new JsonLinesReader().read(text);

describe('JsonDataReader', () => {
  it('reads a JSON that starts with a byte order mark', () => {
    expect(printJson(read('\u{feff}{"a":1}').tree)).toBe('{"a":1}');
    expect(failure(() => read('\u{feff}{"a":}')).details.position).toEqual({ line: 1, column: 6 });
  });

  it('keeps numbers exactly as written', () => {
    expect(printJson(read('[1.0, 12345678901234567890, -0.5e10]').tree)).toBe(
      '[1.0,12345678901234567890,-0.5e10]',
    );
  });

  it('keeps the last value of a key written twice, at the first place, and says so (A8)', () => {
    const result = read('{"a": 1, "b": 2,\n "a": 3}');
    expect(printJson(result.tree)).toBe('{"a":3,"b":2}');
    expect(result.losses).toEqual([
      { kind: 'duplicate-key', count: 1, where: ['2'], items: ['a'] },
    ]);
  });

  it('gives the line and column of a fault (E2)', () => {
    const error = failure(() => read('{\n  "a": 1,\n}'));
    expect(error.code).toBe('invalid-source');
    expect(error.details).toMatchObject({
      reason: 'json',
      position: { line: 3, column: 1 },
      jsonIssue: { code: 'trailing-comma' },
    });
  });

  it('refuses nothing, and nesting past 128 levels (E1, E4)', () => {
    expect(failure(() => read('  ')).code).toBe('empty');
    expect(failure(() => read('['.repeat(129) + ']'.repeat(129))).details).toEqual({ limit: 128 });
    expect(() => read('['.repeat(128) + ']'.repeat(128))).not.toThrow();
  });

  it('keeps __proto__ as an ordinary key (spec § 5)', () => {
    const result = read('{"__proto__": {"x": 1}, "constructor": 2}');
    expect(printJson(result.tree)).toBe('{"__proto__":{"x":1},"constructor":2}');
    expect(({} as Record<string, unknown>)['x']).toBeUndefined();
  });
});

describe('JsonLinesReader', () => {
  it('reads one value per line, skipping empty lines', () => {
    const result = readLines('\u{feff}{"a":1}\r\n\n[2]\n"x"\n');
    expect(printJson(result.tree)).toBe('[{"a":1},[2],"x"]');
    expect(result.stats).toEqual({ rows: 3 });
  });

  it('names the line that does not read', () => {
    const error = failure(() => readLines('{"a":1}\n\n{"b":}'));
    expect(error.details).toMatchObject({ reason: 'json', position: { line: 3, column: 6 } });
  });

  it('notes keys written twice with their line', () => {
    expect(readLines('{}\n{"a":1,"a":2}').losses).toEqual([
      { kind: 'duplicate-key', count: 1, where: ['2'], items: ['a'] },
    ]);
  });

  it('refuses a text of empty lines', () => {
    expect(failure(() => readLines('\n \n')).code).toBe('empty');
  });
});

describe('JsonDataWriter', () => {
  const tree = read('{"b": [1.0, 12345678901234567890], "a": "x\u{202e}y\u{200b}"}').tree;

  it('writes with the indentation asked, escaping hidden characters (spec § 5)', () => {
    expect(new JsonDataWriter().write(tree, DEFAULT_WRITE_OPTIONS.json).text).toBe(
      '{\n  "b": [\n    1.0,\n    12345678901234567890\n  ],\n  "a": "x\\u202ey\\u200b"\n}\n',
    );
  });

  it('minifies, sorts keys and writes CRLF', () => {
    expect(
      new JsonDataWriter().write(tree, { indent: 'minify', sortKeys: true, lineEnding: 'lf' }).text,
    ).toBe('{"a":"x\\u202ey\\u200b","b":[1.0,12345678901234567890]}\n');
    expect(
      new JsonDataWriter().write(read('{"a":[]}').tree, {
        indent: 'tab',
        sortKeys: false,
        lineEnding: 'crlf',
      }).text,
    ).toBe('{\r\n\t"a": []\r\n}\r\n');
  });

  it('stops at the output limit (E13)', () => {
    const small = new JsonDataWriter({ ...DATA_LIMITS, maxOutputBytes: 20 });
    expect(
      failure(() =>
        small.write(read('["' + 'x'.repeat(30) + '"]').tree, DEFAULT_WRITE_OPTIONS.json),
      ).code,
    ).toBe('output-too-large');
    // Short texts, but the indentation passes the limit.
    expect(
      failure(() => small.write(read('[1,2,3,4,5,6]').tree, DEFAULT_WRITE_OPTIONS.json)).code,
    ).toBe('output-too-large');
  });
});

describe('JsonLinesWriter', () => {
  it('writes one line per element of a root array', () => {
    const result = new JsonLinesWriter().write(read('[{"b":1,"a":2},[3]]').tree, {
      sortKeys: true,
      lineEnding: 'crlf',
    });
    expect(result.text).toBe('{"a":2,"b":1}\r\n[3]\r\n');
    expect(result.losses).toEqual([]);
    expect(result.rows).toBe(2);
  });

  it('writes one line for another root, and says so', () => {
    const result = new JsonLinesWriter().write(read('{"a":1}').tree, DEFAULT_WRITE_OPTIONS.jsonl);
    expect(result.text).toBe('{"a":1}\n');
    expect(result.losses).toEqual([{ kind: 'single-line-output', count: 1 }]);
  });

  it('writes nothing for an empty array', () => {
    expect(new JsonLinesWriter().write(read('[]').tree, DEFAULT_WRITE_OPTIONS.jsonl).text).toBe('');
  });
});
