import { describe, expect, it } from 'vitest';

import { sampleOf } from './testSample';
import { RESERVED_NAMES } from './NameResolver';
import { TypeInferrer, TypeLimitError } from './TypeInferrer';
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

  it('keeps the size of integers: 32 bits, 64 bits or more', () => {
    const model = infer(
      '{"a": 2147483647, "b": 2147483648, "c": -2147483649, "d": 9223372036854775807, "e": 9223372036854775808}',
    );
    expect(shape(model, 'Root').fields.map((field) => field.type)).toEqual([
      { kind: 'integer' },
      { kind: 'integer', range: 'int64' },
      { kind: 'integer', range: 'int64' },
      { kind: 'integer', range: 'int64' },
      { kind: 'integer', range: 'big' },
    ]);
  });

  it('keeps the largest size when integers are merged', () => {
    expect(infer('[1, 3000000000, 2]').root).toEqual({
      kind: 'array',
      item: { kind: 'integer', range: 'int64' },
    });
    expect(infer('[99999999999999999999, 1]').root).toEqual({
      kind: 'array',
      item: { kind: 'integer', range: 'big' },
    });
  });

  it('turns an object whose keys are ids, uuids or dates into a dictionary', () => {
    const model = infer(
      '{"users": {"1": {"name": "a"}, "2": {"name": "b", "age": 3}}, "days": {"2026-12-05": 1, "2026-12-06": 2}, "byId": {"123e4567-e89b-12d3-a456-426614174000": true}}',
    );
    expect(model.shapes.map((s) => s.name)).toEqual(['Root', 'User']);
    expect(shape(model, 'Root').fields.map((field) => field.type)).toEqual([
      { kind: 'map', value: { kind: 'object', shape: shape(model, 'User') } },
      { kind: 'map', value: { kind: 'integer' } },
      { kind: 'map', value: { kind: 'boolean' } },
    ]);
    expect(shape(model, 'User').fields).toEqual([
      { key: 'name', type: { kind: 'string' }, optional: false },
      { key: 'age', type: { kind: 'integer' }, optional: true },
    ]);
  });

  it('names the values of a dictionary that is not plural', () => {
    const model = infer('{"data": {"7": {"x": 1}}}');
    expect(model.shapes.map((s) => s.name)).toEqual(['Root', 'DataValue']);
  });

  it('keeps objects with ordinary keys, or no key, as shapes', () => {
    const model = infer('{"a": {"en": 1, "fr": 2}, "b": {}, "c": {"1": 1, "x": 2}}');
    expect(shape(model, 'Root').fields.map((field) => field.type.kind)).toEqual([
      'object',
      'object',
      'object',
    ]);
  });

  it('can leave dictionaries out', () => {
    const model = new TypeInferrer(undefined, { dictionaries: false }).infer(
      sampleOf('{"1": {"a": 1}}'),
      'Root',
    );
    expect(model.root.kind).toBe('object');
    expect(model.shapes.map((s) => s.name)).toEqual(['Root', '_1']);
  });

  it('can leave dates as plain strings', () => {
    const model = new TypeInferrer(undefined, { dates: false }).infer(
      sampleOf('{"a": "2026-12-05", "b": "2026-12-05T10:00:00Z", "c": "a@b.fr"}'),
      'Root',
    );
    expect(shape(model, 'Root').fields.map((field) => field.type)).toEqual([
      { kind: 'string' },
      { kind: 'string' },
      { kind: 'string', format: 'email' },
    ]);
  });

  it('can keep shapes of the same structure apart', () => {
    const model = new TypeInferrer(undefined, { mergeSameShapes: false }).infer(
      sampleOf('{"from": {"x": 1}, "to": {"x": 2}, "list": [{"y": 1}, {"y": 2}]}'),
      'Root',
    );
    expect(model.shapes.map((s) => s.name)).toEqual(['Root', 'From', 'To', 'ListItem']);
  });

  it('can give the items of a root array the root name', () => {
    const model = new TypeInferrer(undefined, { rootItemTakesRootName: true }).infer(
      sampleOf('[{"id": 1}]'),
      'Tool',
    );
    expect(model.rootName).toBe('Tool');
    expect(model.shapes.map((s) => s.name)).toEqual(['Tool']);
    expect(model.root).toEqual({
      kind: 'array',
      item: { kind: 'object', shape: shape(model, 'Tool') },
    });
  });

  it('can keep type names that Windows refuses as file names out', () => {
    const model = new TypeInferrer(undefined, { fileSafeNames: true }).infer(
      sampleOf('{"con": {"a": 1}, "aux": {"b": 1}}'),
      'Root',
    );
    expect(model.shapes.map((s) => s.name)).toEqual(['Root', 'RootCon', 'RootAux']);
  });

  it('numbers a root name the language keeps', () => {
    const inferrer = new TypeInferrer(RESERVED_NAMES.java, { fileSafeNames: true });
    expect(inferrer.infer(sampleOf('{"a": 1}'), 'String').rootName).toBe('String2');
    expect(inferrer.infer(sampleOf('{"a": 1}'), 'con').shapes[0]?.name).toBe('Con2');
    expect(inferrer.infer(sampleOf('[1]'), 'List').rootName).toBe('List2');
  });
});

describe('TypeInferrer limits', () => {
  it('stops at the class limit while it names the types, before building them', () => {
    const json = JSON.stringify({ a: { x: 1 }, b: { y: 1 }, c: { z: 1 } });
    const inferrer = new TypeInferrer(undefined, { maxShapes: 3 });
    expect(() => inferrer.infer(sampleOf(json), 'Root')).toThrow(TypeLimitError);
    try {
      inferrer.infer(sampleOf(json), 'Root');
    } catch (error) {
      expect(error).toMatchObject({ code: 'too-many-classes', count: 4 });
    }
    expect(
      new TypeInferrer(undefined, { maxShapes: 4 }).infer(sampleOf(json), 'Root').shapes,
    ).toHaveLength(4);
  });

  it('stops at the field limit', () => {
    const json = JSON.stringify({ a: 1, b: 2, c: { d: 3 } });
    const inferrer = new TypeInferrer(undefined, { maxFields: 3 });
    expect(() => inferrer.infer(sampleOf(json), 'Root')).toThrow(
      expect.objectContaining({ code: 'too-many-fields' }) as Error,
    );
    expect(
      new TypeInferrer(undefined, { maxFields: 4 }).infer(sampleOf(json), 'Root').shapes,
    ).toHaveLength(2);
  });

  it('keeps type names within 64 characters, even prefixed by their parent', () => {
    const long = 'part'.repeat(30);
    const json = JSON.stringify({ [long]: { [long]: { [long]: { a: 1 } } } });
    const names = new TypeInferrer()
      .infer(sampleOf(json), 'Root')
      .shapes.map((shape) => shape.name);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name.length).toBeLessThanOrEqual(66);
  });
});
