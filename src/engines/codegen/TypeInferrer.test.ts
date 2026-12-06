import { describe, expect, it } from 'vitest';

import { sampleOf } from './testSample';
import { TypeInferrer } from './TypeInferrer';
import type { ObjectShape, TypeModel } from './TypeModel';

function infer(json: string, rootName = 'Root'): TypeModel {
  return new TypeInferrer().infer(sampleOf(json), rootName);
}

function shape(model: TypeModel, name: string): ObjectShape {
  const found = model.shapes.find((candidate) => candidate.name === name);
  if (found === undefined) {
    throw new Error(`No shape ${name} in ${model.shapes.map((s) => s.name).join(', ')}`);
  }
  return found;
}

describe('TypeInferrer', () => {
  it('reads the primitive types of an object', () => {
    const model = infer('{"name": "Zap", "count": 3, "ratio": 0.5, "on": true, "none": null}');
    expect(model.rootName).toBe('Root');
    expect(model.root.kind).toBe('object');
    expect(shape(model, 'Root').fields).toEqual([
      { key: 'name', type: { kind: 'string' }, optional: false },
      { key: 'count', type: { kind: 'integer' }, optional: false },
      { key: 'ratio', type: { kind: 'number' }, optional: false },
      { key: 'on', type: { kind: 'boolean' }, optional: false },
      { key: 'none', type: { kind: 'null' }, optional: false },
    ]);
  });

  it('keeps 1.0 as a decimal number', () => {
    const model = infer('{"a": 1.0, "b": -2}');
    expect(shape(model, 'Root').fields.map((field) => field.type.kind)).toEqual([
      'number',
      'integer',
    ]);
  });

  it('names nested objects from their key and array items from the singular', () => {
    const model = infer('{"author": {"name": "L"}, "tools": [{"id": "a"}]}');
    expect(model.shapes.map((s) => s.name)).toEqual(['Root', 'Author', 'Tool']);
    expect(shape(model, 'Root').fields[1]?.type).toEqual({
      kind: 'array',
      item: { kind: 'object', shape: shape(model, 'Tool') },
    });
  });

  it('turns the root name into a type name', () => {
    expect(infer('{}', 'my data').rootName).toBe('MyData');
    expect(infer('{}', '').rootName).toBe('Root');
  });

  it('makes a key missing from one object of an array optional', () => {
    const model = infer('[{"id": 1, "aliases": ["a"]}, {"id": 2}]');
    expect(shape(model, 'RootItem').fields).toEqual([
      { key: 'id', type: { kind: 'integer' }, optional: false },
      { key: 'aliases', type: { kind: 'array', item: { kind: 'string' } }, optional: true },
    ]);
  });

  it('makes a field nullable, null last', () => {
    const model = infer('[{"note": null}, {"note": "x"}]');
    expect(shape(model, 'RootItem').fields[0]?.type).toEqual({
      kind: 'union',
      members: [{ kind: 'string' }, { kind: 'null' }],
    });
  });

  it('merges integers and decimals into number', () => {
    const model = infer('[1, 2.5]');
    expect(model.root).toEqual({ kind: 'array', item: { kind: 'number' } });
  });

  it('turns a mixed array into a union', () => {
    const model = infer('[1, "a", true, 2]');
    expect(model.root).toEqual({
      kind: 'array',
      item: {
        kind: 'union',
        members: [{ kind: 'integer' }, { kind: 'string' }, { kind: 'boolean' }],
      },
    });
  });

  it('merges a union with more members', () => {
    const model = infer('[[1, "a"], [null, true]]');
    expect(model.root).toEqual({
      kind: 'array',
      item: {
        kind: 'array',
        item: {
          kind: 'union',
          members: [{ kind: 'integer' }, { kind: 'string' }, { kind: 'boolean' }, { kind: 'null' }],
        },
      },
    });
  });

  it('gives an empty array unknown items', () => {
    expect(infer('[]').root).toEqual({ kind: 'array', item: { kind: 'unknown' } });
  });

  it('merges arrays of arrays', () => {
    const model = infer('[[1], [2.5], []]');
    expect(model.root).toEqual({
      kind: 'array',
      item: { kind: 'array', item: { kind: 'number' } },
    });
  });

  it('recognises string formats found on every value', () => {
    const model = infer(
      '[{"at": "2026-12-05T10:00:00Z", "day": "2026-12-05", "mail": "a@b.fr", "site": "https://lyamml.fr", "id": "123e4567-e89b-12d3-a456-426614174000"}]',
    );
    expect(shape(model, 'RootItem').fields.map((field) => field.type)).toEqual([
      { kind: 'string', format: 'date-time' },
      { kind: 'string', format: 'date' },
      { kind: 'string', format: 'email' },
      { kind: 'string', format: 'uri' },
      { kind: 'string', format: 'uuid' },
    ]);
  });

  it.each([
    '2026-12-06T10:00Z',
    '2026-12-06T25:61:00Z',
    '2026-02-31',
    '2026-02-29',
    'a,b@c.de',
    'éa@example.com',
    'a@exämple.com',
    'a..b@example.com',
    'https://exämple.com',
    'http://[::1',
    'https://a b.com',
  ])('gives no format to %s, which a validator would refuse', (value) => {
    expect(infer(JSON.stringify(value)).root).toEqual({ kind: 'string' });
  });

  it('keeps the format of values a validator accepts', () => {
    expect(infer('"2024-02-29"').root).toEqual({ kind: 'string', format: 'date' });
    expect(infer('"2026-12-06T23:59:59.5+01:00"').root).toEqual({
      kind: 'string',
      format: 'date-time',
    });
    expect(infer('"first.last+tag@sub.example.com"').root).toEqual({
      kind: 'string',
      format: 'email',
    });
    expect(infer('"http://localhost:8080/a/b?c=d&e=%20"').root).toEqual({
      kind: 'string',
      format: 'uri',
    });
  });

  it('drops a format that only some values have', () => {
    const model = infer('["2026-12-05", "tomorrow"]');
    expect(model.root).toEqual({ kind: 'array', item: { kind: 'string' } });
  });

  it('keeps the root name for the root when an object below wants it too', () => {
    const model = infer('[{"root": {"a": 1}}]');
    expect(model.rootName).toBe('Root');
    expect(model.shapes.map((s) => s.name)).not.toContain('Root');
    expect(new Set(model.shapes.map((s) => s.name)).size).toBe(model.shapes.length);
  });

  it('never names a shape like a global type or a keyword', () => {
    const model = infer('{"error": {"a": 1}, "date": {"b": 1}, "response": {"c": 1}}');
    const names = model.shapes.map((s) => s.name);
    expect(names).not.toContain('Error');
    expect(names).not.toContain('Date');
    expect(names).not.toContain('Response');
    expect(names).toHaveLength(4);
  });

  it('tells names apart without regard to case', () => {
    const model = infer('{"data": {"a": 1}, "DATA": {"b": 1}}');
    const names = model.shapes.map((s) => s.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });

  it('shares one shape between objects of the same structure', () => {
    const model = infer('{"from": {"x": 1, "y": 2}, "to": {"x": 3, "y": 4}}');
    expect(model.shapes.map((s) => s.name)).toEqual(['Root', 'From']);
    const [from, to] = shape(model, 'Root').fields;
    expect(from?.type).toEqual(to?.type);
  });

  it('prefixes a taken name with the parent name', () => {
    const model = infer(
      '{"a": {"item": {"x": 1}}, "b": {"item": {"y": 2}}, "c": {"item": {"z": 3}}, "d": {"b": {"item": {"w": 4}}}}',
    );
    expect(model.shapes.map((s) => s.name)).toEqual([
      'Root',
      'A',
      'Item',
      'B',
      'BItem',
      'C',
      'CItem',
      'D',
      'DB',
      'DBItem',
    ]);
  });

  it('numbers a name when the prefixed one is taken too', () => {
    const model = infer('{"item": {"a": 1}, "rootItem": {"b": 1}, "item_": {"c": 1}}');
    expect(model.shapes.map((s) => s.name)).toEqual(['Root', 'Item', 'RootItem', 'RootItem2']);
  });

  it('uses the last value of a key written twice', () => {
    const model = infer('{"a": 1, "a": "x"}');
    expect(shape(model, 'Root').fields).toEqual([
      { key: 'a', type: { kind: 'string' }, optional: false },
    ]);
  });

  it('keeps keys such as __proto__ as plain fields', () => {
    const model = infer('{"__proto__": {"polluted": true}, "constructor": 1}');
    expect(shape(model, 'Root').fields.map((field) => field.key)).toEqual([
      '__proto__',
      'constructor',
    ]);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });

  it('describes a primitive root', () => {
    expect(infer('"text"').root).toEqual({ kind: 'string' });
    expect(infer('"text"').shapes).toEqual([]);
  });

  it('merges objects inside a union with other types', () => {
    const model = infer('[{"a": 1}, "x", {"b": true}]');
    const item = model.root.kind === 'array' ? model.root.item : undefined;
    expect(item?.kind).toBe('union');
    expect(shape(model, 'RootItem').fields).toEqual([
      { key: 'a', type: { kind: 'integer' }, optional: true },
      { key: 'b', type: { kind: 'boolean' }, optional: true },
    ]);
  });
});
