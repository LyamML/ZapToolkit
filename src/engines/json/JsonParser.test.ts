import { JsonError } from './JsonError';
import { JSON_LIMITS } from './JsonLimits';
import type { JsonNode } from './JsonNode';
import { analyzeJson, checkLimits, nestingDepth, utf8Length, type JsonIssue } from './JsonParser';

function issueOf(text: string): JsonIssue {
  const analysis = analyzeJson(text);
  if (analysis.status !== 'invalid') {
    throw new Error(`Expected an invalid text, got ${analysis.status}`);
  }
  return analysis.issue;
}

function rootOf(text: string): JsonNode {
  const analysis = analyzeJson(text);
  if (analysis.status !== 'valid') {
    throw new Error(`Expected a valid text, got ${analysis.status}`);
  }
  return analysis.root;
}

describe('analyzeJson', () => {
  it('says an empty or blank text is empty', () => {
    expect(analyzeJson('')).toEqual({ status: 'empty' });
    expect(analyzeJson('  \n ')).toEqual({ status: 'empty' });
  });

  it('builds Zap’s tree with positions, raw numbers and raw strings', () => {
    const text = '{"a": [1.0, 12345678901234567890, "\\u00e9"], "b": true, "c": null}';
    const analysis = analyzeJson(text);

    expect(analysis.status).toBe('valid');
    if (analysis.status !== 'valid') return;
    expect(analysis.bytes).toBe(text.length);
    const root = analysis.root;
    expect(root.kind).toBe('object');
    if (root.kind !== 'object') return;
    expect(root.entries.map((entry) => entry.key)).toEqual(['a', 'b', 'c']);
    const array = root.entries[0]?.value;
    expect(array?.kind).toBe('array');
    if (array?.kind !== 'array') return;
    expect(array.items[0]).toMatchObject({ kind: 'number', raw: '1.0', offset: 7, length: 3 });
    expect(array.items[1]).toMatchObject({ kind: 'number', raw: '12345678901234567890' });
    expect(array.items[2]).toMatchObject({ kind: 'string', value: 'é', raw: '"\\u00e9"' });
    expect(root.entries[1]?.value).toMatchObject({ kind: 'boolean', value: true });
    expect(root.entries[2]?.value).toMatchObject({ kind: 'null' });
  });

  it('keeps __proto__ as an ordinary key and leaves Object.prototype alone', () => {
    const root = rootOf('{"__proto__": {"polluted": 1}, "constructor": {"prototype": {}}}');

    expect(root.kind === 'object' && root.entries.map((entry) => entry.key)).toEqual([
      '__proto__',
      'constructor',
    ]);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });

  it('notes a key written twice in one object, with both lines', () => {
    const analysis = analyzeJson('{\n  "name": 1,\n  "x": 2,\n  "name": 3\n}');

    expect(analysis.status === 'valid' && analysis.duplicates).toEqual([
      { key: 'name', lines: [2, 4] },
    ]);
  });

  it.each([
    ["{'a': 1}", 'single-quotes', 1, 2],
    ['{"a": “x”}', 'smart-quotes', 1, 7],
    ['{"a": 1,}', 'trailing-comma', 1, 9],
    ['[1,\n2,\n]', 'trailing-comma', 3, 1],
    ['{"a": 1 "b": 2}', 'missing-comma', 1, 9],
    ['{"a" 1}', 'missing-colon', 1, 6],
    ['{name: 1}', 'unquoted-key', 1, 2],
    ['{"a": 1 // note\n}', 'comment', 1, 9],
    ['{"a": 1 /* note', 'comment', 1, 9],
    ['{"a": 1', 'unexpected-end', 1, 8],
    ['[1, 2', 'unexpected-end', 1, 6],
    ['{"a": ', 'unexpected-end', 1, 7],
    ['{"a": "x', 'unexpected-end', 1, 7],
    ['[1;2]', 'unexpected', 1, 3],
    ['{"a": 1 ]', 'unexpected', 1, 9],
    ['{"a": 1} x', 'trailing-text', 1, 10],
    ['{"a": 1} {', 'trailing-text', 1, 10],
    ['{"a": 01}', 'bad-number', 1, 7],
    ['[1.]', 'bad-number', 1, 2],
    ['{"a": NaN}', 'bad-literal', 1, 7],
    ['{"a": undefined}', 'bad-literal', 1, 7],
    ['{"a": -Infinity}', 'bad-literal', 1, 7],
    ['{"a": "x\ny"}', 'control-character', 1, 9],
    ['["a\tb"]', 'control-character', 1, 4],
    ['{"a": "\\q"}', 'bad-escape', 1, 8],
    ['["\\u12g4"]', 'bad-escape', 1, 3],
    ['{"a": foo}', 'unexpected', 1, 7],
  ] as const)('names the fault of %j', (text, code, line, column) => {
    expect(issueOf(text)).toMatchObject({ code, line, column });
  });

  it('gives the details each message needs', () => {
    expect(issueOf('{name: 1}').text).toBe('name');
    expect(issueOf('{"a": 1,}').expected).toBe('}');
    expect(issueOf('[1, 2').expected).toBe(']');
    expect(issueOf('{"a": 01}').text).toBe('01');
    expect(issueOf('{"a": NaN}').text).toBe('NaN');
    expect(issueOf('{"a": -Infinity}').text).toBe('-Infinity');
    expect(issueOf('[1;2]').text).toBe(';2');
  });

  it('accepts every JSON value at the root', () => {
    expect(rootOf(' "text" ')).toMatchObject({ kind: 'string', value: 'text' });
    expect(rootOf('-0.5e10')).toMatchObject({ kind: 'number', raw: '-0.5e10' });
    expect(rootOf('false')).toMatchObject({ kind: 'boolean', value: false });
    expect(rootOf('null')).toMatchObject({ kind: 'null' });
    expect(rootOf('[]')).toMatchObject({ kind: 'array', items: [] });
  });
});

describe('limits, checked before parsing', () => {
  it('counts UTF-8 bytes', () => {
    expect(utf8Length('aé€😀')).toBe(1 + 2 + 3 + 4);
  });

  it('measures nesting without counting brackets in strings', () => {
    expect(nestingDepth('[[{"a": "[[[["}]]]')).toBe(3);
    expect(nestingDepth('"\\"[" ')).toBe(0);
  });

  it('refuses a text over 10 MB, one byte over', () => {
    const text = `"${'a'.repeat(JSON_LIMITS.maxBytes - 1)}"`;

    expect(() => checkLimits(text)).toThrow(JsonError);
    try {
      checkLimits(text);
    } catch (error) {
      expect(error).toMatchObject({
        code: 'too-large',
        details: { bytes: JSON_LIMITS.maxBytes + 1 },
      });
    }
  });

  it('refuses a text whose UTF-8 bytes go over the limit', () => {
    const text = 'é'.repeat(JSON_LIMITS.maxBytes / 2 + 1);

    expect(() => checkLimits(text)).toThrow(expect.objectContaining({ code: 'too-large' }));
  });

  it('refuses 513 levels and accepts 512', () => {
    const deep = (levels: number) => '['.repeat(levels) + ']'.repeat(levels);

    expect(analyzeJson(deep(512)).status).toBe('valid');
    expect(() => analyzeJson(deep(513))).toThrow(expect.objectContaining({ code: 'too-deep' }));
  });
});
