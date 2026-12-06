import type { JsonNode } from './JsonNode';
import { analyzeJson } from './JsonParser';
import { JsonTree, rowId, type TreeRow } from './JsonTree';

function parse(text: string): JsonNode {
  const analysis = analyzeJson(text);
  if (analysis.status !== 'valid') {
    throw new Error('invalid');
  }
  return analysis.root;
}

function labels(rows: readonly TreeRow[]): string[] {
  return rows.map((row) =>
    row.kind === 'more'
      ? `${'  '.repeat(row.depth)}+${String(row.hidden)}`
      : `${'  '.repeat(row.depth)}${String(row.step ?? '$')}`,
  );
}

describe('JsonTree', () => {
  const root = parse('{"b": {"x": {"deep": 1}}, "a": [1, 2]}');
  const tree = new JsonTree(root);

  it('opens the root and two levels at first', () => {
    const expanded = tree.initialExpanded();

    expect([...expanded]).toEqual(['$', "$['b']", "$['a']"]);
    expect(labels(tree.rows({ expanded, shown: new Map(), sortKeys: false }))).toEqual([
      '$',
      '  b',
      '    x',
      '  a',
      '    0',
      '    1',
    ]);
  });

  it('gives each line its level, place and size, and whether it is open', () => {
    const rows = tree.rows({ expanded: tree.initialExpanded(), shown: new Map(), sortKeys: false });

    expect(rows[1]).toMatchObject({
      id: "$['b']",
      depth: 1,
      position: 1,
      setSize: 2,
      expanded: true,
    });
    expect(rows[2]).toMatchObject({ location: ['b', 'x'], expanded: false });
    expect(rows[5]).toMatchObject({ step: 1, position: 2, setSize: 2 });
  });

  it('sorts keys on screen only', () => {
    const rows = tree.rows({ expanded: new Set(['$']), shown: new Map(), sortKeys: true });

    expect(labels(rows)).toEqual(['$', '  a', '  b']);
  });

  it('expands everything within the pages shown', () => {
    const expanded = tree.allContainers({ shown: new Map() });

    expect(labels(tree.rows({ expanded, shown: new Map(), sortKeys: false }))).toEqual([
      '$',
      '  b',
      '    x',
      '      deep',
      '  a',
      '    0',
      '    1',
    ]);
  });

  it('shows 100 children of a long array, then a line for the rest', () => {
    const long = new JsonTree(
      parse(JSON.stringify(Array.from({ length: 250 }, (_, index) => index))),
    );
    const expanded = new Set(['$']);

    const first = long.rows({ expanded, shown: new Map(), sortKeys: false });
    const more = first.at(-1);

    expect(first).toHaveLength(102);
    expect(more).toMatchObject({
      kind: 'more',
      parentId: '$',
      hidden: 150,
      canShowAll: true,
      position: 101,
      setSize: 101,
    });
    expect(long.rows({ expanded, shown: new Map([['$', 200]]), sortKeys: false })).toHaveLength(
      202,
    );
    expect(long.rows({ expanded, shown: new Map([['$', 5000]]), sortKeys: false })).toHaveLength(
      251,
    );
  });

  it('cannot show more than 5 000 children at once', () => {
    const huge = new JsonTree(parse(`[${Array.from({ length: 5001 }, () => '0').join(',')}]`));
    const rows = huge.rows({ expanded: new Set(['$']), shown: new Map(), sortKeys: false });

    expect(rows.at(-1)).toMatchObject({ kind: 'more', canShowAll: false });
  });

  it('gives a key written twice, and what is under it, ids of its own', () => {
    const twice = new JsonTree(parse('{"a": {"x": 1}, "a": {"x": 2}}'));
    const expanded = twice.allContainers({ shown: new Map() });
    const rows = twice.rows({ expanded, shown: new Map(), sortKeys: true });
    const ids = rows.map((row) => row.id);

    expect(rows).toHaveLength(5);
    expect(new Set(ids).size).toBe(5);
    expect(ids.slice(0, 3)).toEqual(['$', "$['a']", "$['a']['x']"]);
  });

  it('builds ids from normalized paths', () => {
    expect(rowId(['a b', 0])).toBe("$['a b'][0]");
  });
});
