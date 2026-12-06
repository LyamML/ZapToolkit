import type { JsonNode } from './JsonNode';
import { JsonP3QueryEngine } from './JsonP3QueryEngine';
import { JsonQueryError } from './JsonQueryEngine';
import { analyzeJson } from './JsonParser';
import { printJson } from './JsonPrinter';

function parse(text: string): JsonNode {
  const analysis = analyzeJson(text);
  if (analysis.status !== 'valid') {
    throw new Error('invalid');
  }
  return analysis.root;
}

const doc = parse(
  JSON.stringify({
    tools: [
      { id: 'pdf', name: 'PDF', ready: true },
      { id: 'qr', name: 'QR', ready: true, aliases: ['wifi'] },
      { id: 'json', name: 'JSON', ready: false, big: 1 },
    ],
  }).replace('"big":1', '"big":12345678901234567890'),
);

describe('JsonP3QueryEngine', () => {
  const engine = new JsonP3QueryEngine();

  function values(expression: string): string[] {
    return engine.query(doc, expression).map((match) => printJson(match.node));
  }

  it('runs RFC 9535 queries: members, indexes, slices, wildcards, descendants, filters', () => {
    expect(values('$.tools[*].id')).toEqual(['"pdf"', '"qr"', '"json"']);
    expect(values('$.tools[-1].name')).toEqual(['"JSON"']);
    expect(values('$.tools[0:2].id')).toEqual(['"pdf"', '"qr"']);
    expect(values('$..aliases[0]')).toEqual(['"wifi"']);
    expect(values('$.tools[?@.ready == true].name')).toEqual(['"PDF"', '"QR"']);
    expect(values("$['tools'][?length(@.id) > 3].id")).toEqual(['"json"']);
  });

  it('gives Zap’s node with its raw number and its location', () => {
    const [match] = engine.query(doc, '$..big');

    expect(match?.location).toEqual(['tools', 2, 'big']);
    expect(match && printJson(match.node)).toBe('12345678901234567890');
    expect(match?.node.offset).toBeGreaterThan(0);
  });

  it('finds nothing without an error', () => {
    expect(values('$.missing')).toEqual([]);
  });

  it('names where a query is broken, from 1', () => {
    expect(() => engine.query(doc, '$.tools[')).toThrow(JsonQueryError);
    try {
      engine.query(doc, "$['tools");
    } catch (error) {
      expect(error).toMatchObject({ code: 'query-syntax', column: 4 });
    }
    expect(() => engine.query(doc, 'tools')).toThrow(expect.objectContaining({ column: 1 }));
  });

  it('keeps a __proto__ key as a key', () => {
    expect(
      engine.query(parse('{"__proto__": {"x": 1}}'), '$.__proto__.x').map((m) => printJson(m.node)),
    ).toEqual(['1']);
    expect(({} as Record<string, unknown>)['x']).toBeUndefined();
  });
});
