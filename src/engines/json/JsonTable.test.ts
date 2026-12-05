import type { JsonNode } from './JsonNode';
import { analyzeJson } from './JsonParser';
import { tableOf } from './JsonTable';

function parse(text: string): JsonNode {
  const analysis = analyzeJson(text);
  if (analysis.status !== 'valid') {
    throw new Error('invalid');
  }
  return analysis.root;
}

describe('tableOf', () => {
  it('finds the first array of objects and makes one column per key', () => {
    const table = tableOf(
      parse(
        '{"a": [1], "tools": [{"id": "x", "author": {"name": "Lea"}, "n": 1.0}, {"id": "<b>", "tags": [1, 2], "ok": null}]}',
      ),
    );

    expect(table).toEqual({
      location: ['tools'],
      columns: ['id', 'author.name', 'n', 'tags', 'ok'],
      rows: [
        ['x', 'Lea', '1.0', undefined, undefined],
        ['<b>', undefined, undefined, '[1,2]', 'null'],
      ],
      total: 2,
    });
  });

  it('takes an array of objects at the root', () => {
    expect(tableOf(parse('[{"a": true}, {"a": false, "b": {}}]'))).toMatchObject({
      location: [],
      columns: ['a', 'b'],
      rows: [
        ['true', undefined],
        ['false', '{}'],
      ],
    });
  });

  it('shows 1 000 rows at most, with the total', () => {
    const table = tableOf(parse(JSON.stringify(Array.from({ length: 1200 }, (_, id) => ({ id })))));

    expect(table?.rows).toHaveLength(1000);
    expect(table?.total).toBe(1200);
  });

  it('finds nothing without an array of objects', () => {
    expect(tableOf(parse('{"a": [1, {"b": 2}], "c": []}'))).toBeUndefined();
    expect(tableOf(parse('3'))).toBeUndefined();
  });
});
