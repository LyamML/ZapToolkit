import type { JsonNode } from './JsonNode';
import { analyzeJson } from './JsonParser';
import { compareKeys, printJson, stringNode } from './JsonPrinter';

function parse(text: string): JsonNode {
  const analysis = analyzeJson(text);
  if (analysis.status !== 'valid') {
    throw new Error('invalid');
  }
  return analysis.root;
}

describe('printJson', () => {
  const text = '{"b": [1.0, 12345678901234567890, {}], "a": {"z": "\\u00e9", "y": []}, "c": null}';

  it('formats with two spaces by default style, keeping raw numbers and strings', () => {
    expect(printJson(parse(text), { indent: 2 })).toBe(
      [
        '{',
        '  "b": [',
        '    1.0,',
        '    12345678901234567890,',
        '    {}',
        '  ],',
        '  "a": {',
        '    "z": "\\u00e9",',
        '    "y": []',
        '  },',
        '  "c": null',
        '}',
      ].join('\n'),
    );
  });

  it('formats with four spaces or a tab', () => {
    expect(printJson(parse('{"a": [true]}'), { indent: 4 })).toBe(
      '{\n    "a": [\n        true\n    ]\n}',
    );
    expect(printJson(parse('{"a": false}'), { indent: 'tab' })).toBe('{\n\t"a": false\n}');
  });

  it('minifies without losing a digit', () => {
    expect(printJson(parse(text))).toBe(
      '{"b":[1.0,12345678901234567890,{}],"a":{"z":"\\u00e9","y":[]},"c":null}',
    );
  });

  it('sorts keys at every depth, arrays kept in order', () => {
    expect(
      printJson(parse('{"b": 1, "a": [{"d": 1, "c": 2}, 0], "B": 2}'), { sortKeys: true }),
    ).toBe('{"B":2,"a":[{"c":2,"d":1},0],"b":1}');
  });

  it('writes keys and strings Zap made itself', () => {
    const node: JsonNode = {
      kind: 'object',
      offset: 0,
      length: 0,
      entries: [{ key: 'a"b', keyOffset: 0, value: stringNode('x\ny') }],
    };

    expect(printJson(node)).toBe(String.raw`{"a\"b":"x\ny"}`);
  });
});

describe('compareKeys', () => {
  it('orders by code point, not by language', () => {
    expect(['é', 'z', 'Z', 'a', '😀', 'ab'].sort(compareKeys)).toEqual([
      'Z',
      'a',
      'ab',
      'z',
      'é',
      '😀',
    ]);
    expect(compareKeys('a', 'a')).toBe(0);
  });
});
