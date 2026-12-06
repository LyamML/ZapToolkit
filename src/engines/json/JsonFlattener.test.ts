import { flattenJson, unflattenJson } from './JsonFlattener';
import { JSON_LIMITS } from './JsonLimits';
import type { JsonNode } from './JsonNode';
import { analyzeJson } from './JsonParser';
import { printJson } from './JsonPrinter';
import { LineIndex } from './LineIndex';

function parse(text: string): JsonNode {
  const analysis = analyzeJson(text);
  if (analysis.status !== 'valid') {
    throw new Error('invalid');
  }
  return analysis.root;
}

function unflatten(text: string, separator: '.' | '_' | '/' = '.'): string {
  const lines = new LineIndex(text);
  return printJson(unflattenJson(parse(text), separator, (offset) => lines.at(offset).line));
}

describe('flattenJson', () => {
  it('flattens objects and arrays into paths, raw values kept', () => {
    const root = parse(
      '{"author": {"name": "Lea"}, "tools": [{"id": 1.0}, 2], "empty": {}, "none": []}',
    );

    expect(printJson(flattenJson(root, '.'))).toBe(
      '{"author.name":"Lea","tools.0.id":1.0,"tools.1":2,"empty":{},"none":[]}',
    );
  });

  it('uses the separator chosen', () => {
    expect(printJson(flattenJson(parse('{"a": {"b": 1}}'), '/'))).toBe('{"a/b":1}');
    expect(printJson(flattenJson(parse('{"a": {"b": 1}}'), '_'))).toBe('{"a_b":1}');
  });

  it('flattens an array at the root and leaves a plain value as it is', () => {
    expect(printJson(flattenJson(parse('[{"a": 1}]'), '.'))).toBe('{"0.a":1}');
    expect(printJson(flattenJson(parse('"text"'), '.'))).toBe('"text"');
    expect(printJson(flattenJson(parse('{}'), '.'))).toBe('{}');
    expect(printJson(flattenJson(parse('[]'), '.'))).toBe('[]');
  });

  it.each([
    ['{"a.b": 1}', '.', 'a.b'],
    ['{"x": {"": 1}}', '.', ''],
    ['{"a": {"b": 1}, "a.b": 2}', '.', 'a.b'],
    ['[{"a/b": 1}]', '/', 'a/b'],
  ] as const)(
    'refuses to flatten %s, which would not come back the same',
    (text, separator, key) => {
      expect(() => flattenJson(parse(text), separator)).toThrow(
        expect.objectContaining({ code: 'flat-ambiguous', details: { key } }),
      );
    },
  );

  it('still flattens a key holding another separator', () => {
    expect(printJson(flattenJson(parse('{"a.b": {"c": 1}}'), '/'))).toBe('{"a.b/c":1}');
  });
});

describe('unflattenJson', () => {
  it('rebuilds objects and arrays', () => {
    expect(unflatten('{"author.name": "Lea", "tools.0.id": 1, "tools.1": 2}')).toBe(
      '{"author":{"name":"Lea"},"tools":[{"id":1},2]}',
    );
  });

  it('goes back to the same document after flattening', () => {
    const text = '{"a":{"b":[1,{"c":null}],"d":{}},"e":[],"f":"g"}';
    const flat = printJson(flattenJson(parse(text), '.'));

    expect(unflatten(flat)).toBe(text);
  });

  it('keeps an object when the numbered keys do not start at 0', () => {
    expect(unflatten('{"a.1": true, "a.2": false}')).toBe('{"a":{"1":true,"2":false}}');
  });

  it.each(['a.__proto__.b', 'constructor', 'x.prototype'])('refuses the key %s', (key) => {
    expect(() => unflatten(JSON.stringify({ [key]: 1 }))).toThrow(
      expect.objectContaining({ code: 'forbidden-key', details: { key } }),
    );
    expect(({} as Record<string, unknown>)['b']).toBeUndefined();
  });

  it('reports a key that is both a value and an object, with both lines', () => {
    expect(() => unflatten('{\n"a": 1,\n"a.b": 2\n}')).toThrow(
      expect.objectContaining({ code: 'flat-conflict', details: { key: 'a', lines: [2, 3] } }),
    );
    expect(() => unflatten('{\n"a.b": 1,\n"a": 2\n}')).toThrow(
      expect.objectContaining({ code: 'flat-conflict', details: { key: 'a', lines: [2, 3] } }),
    );
  });

  it('refuses a key with more parts than the depth limit', () => {
    const key = Array.from({ length: 100_000 }, () => 'a').join('.');

    expect(() => unflatten(JSON.stringify({ [key]: 1 }))).toThrow(
      expect.objectContaining({ code: 'too-deep' }),
    );
    expect(
      unflatten(JSON.stringify({ [Array(JSON_LIMITS.maxDepth).fill('a').join('.')]: 1 })),
    ).toContain('"a"');
  });

  it('refuses a document that is not an object', () => {
    expect(() => unflatten('[1]')).toThrow(expect.objectContaining({ code: 'not-flat' }));
  });
});
