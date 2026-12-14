import type { JsonNode } from './JsonNode';
import { JSON_LIMITS } from './JsonLimits';
import { analyzeJson } from './JsonParser';
import { tableAt, tableOf } from './JsonTable';
import { timeLimit } from '../../test-timing';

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

    expect(table).toMatchObject({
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

  it('walks 100 000 plain values without slowing down', () => {
    const root = parse(JSON.stringify([Array.from({ length: 100_000 }, (_, n) => n), [{ a: 1 }]]));
    const start = performance.now();

    expect(tableOf(root)?.location).toEqual([1]);
    expect(performance.now() - start).toBeLessThan(timeLimit(200));
  });

  it('stops looking after visiting too many objects and arrays', () => {
    const empties = Array.from({ length: JSON_LIMITS.tableScan }, () => []);

    expect(tableOf(parse(JSON.stringify([...empties, [{ a: 1 }]])))).toBeUndefined();
    expect(tableOf(parse(JSON.stringify([...empties.slice(2), [{ a: 1 }]])))).toBeDefined();
  });

  it('builds the table of a chosen array of objects, or nothing', () => {
    const root = parse('{"lines": [{"a": 1}], "pay": [{"b": 2}], "n": [1], "e": []}');

    expect(tableAt(root, ['pay'])).toMatchObject({ location: ['pay'], columns: ['b'], total: 1 });
    expect(tableAt(root, ['n'])).toBeUndefined();
    expect(tableAt(root, ['e'])).toBeUndefined();
    expect(tableAt(root, ['missing'])).toBeUndefined();
  });

  it('gives where the array is in the text', () => {
    const text = '{"pay": [{"b": 2}]}';
    expect(tableOf(parse(text))?.range).toEqual({ offset: 8, length: 10 });
  });
});
