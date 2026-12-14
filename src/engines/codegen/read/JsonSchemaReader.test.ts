import { describe, expect, it } from 'vitest';

import type { ObjectShape, TypeModel, TypeRef } from '../TypeModel';
import { SOURCE_READ_DEFAULTS, SourceReadError } from './Declarations';
import { JsonSchemaReader } from './JsonSchemaReader';
import { timeLimit } from '../../../test-timing';

const LIMITS = { maxDepth: 64, maxClasses: 500, maxFields: 2_000 };

function read(schema: unknown, limits = LIMITS) {
  const text = typeof schema === 'string' ? schema : JSON.stringify(schema);
  return new JsonSchemaReader().read(text, SOURCE_READ_DEFAULTS, limits);
}

function shape(model: TypeModel, name: string): ObjectShape {
  const found = model.shapes.find((candidate) => candidate.name === name);
  if (found === undefined) {
    throw new Error(`no ${name} in ${model.shapes.map((item) => item.name).join(', ')}`);
  }
  return found;
}

function types(model: TypeModel, name: string): Record<string, TypeRef> {
  return Object.fromEntries(shape(model, name).fields.map((field) => [field.key, field.type]));
}

function optional(model: TypeModel, name: string): string[] {
  return shape(model, name)
    .fields.filter((field) => field.optional)
    .map((field) => field.key);
}

function readError(schema: unknown, limits = LIMITS): SourceReadError {
  try {
    read(schema, limits);
  } catch (error) {
    if (error instanceof SourceReadError) return error;
    throw error;
  }
  throw new Error('no error');
}

const NULLABLE = (ref: TypeRef): TypeRef => ({
  kind: 'union',
  members: [ref, { kind: 'null' }],
  declared: true,
});

const USER = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'User',
  type: 'object',
  properties: {
    id: { type: 'integer' },
    email: { type: 'string', format: 'email' },
    site: { type: 'string', format: 'uri' },
    born: { type: 'string', format: 'date' },
    seen: { type: 'string', format: 'date-time' },
    key: { type: 'string', format: 'uuid' },
    other: { type: 'string', format: 'hostname' },
    score: { type: 'number' },
    active: { type: 'boolean' },
    nickname: { type: ['string', 'null'] },
    tags: { type: 'array', items: { type: 'string' } },
  },
  required: ['id', 'email', 'active'],
};

describe('JsonSchemaReader: types (spec 2.4)', () => {
  it('reads type, properties, required and formats', () => {
    const { model, counts, losses } = read(USER);
    expect(model.rootName).toBe('User');
    expect(model.root).toEqual({ kind: 'object', shape: shape(model, 'User') });
    expect(types(model, 'User')).toEqual({
      id: { kind: 'integer' },
      email: { kind: 'string', format: 'email' },
      site: { kind: 'string', format: 'uri' },
      born: { kind: 'string', format: 'date' },
      seen: { kind: 'string', format: 'date-time' },
      key: { kind: 'string', format: 'uuid' },
      other: { kind: 'string' },
      score: { kind: 'number' },
      active: { kind: 'boolean' },
      nickname: NULLABLE({ kind: 'string' }),
      tags: { kind: 'array', item: { kind: 'string' } },
    });
    expect(optional(model, 'User')).toEqual([
      'site',
      'born',
      'seen',
      'key',
      'other',
      'score',
      'nickname',
      'tags',
    ]);
    expect(counts.class).toBe(1);
    expect(losses).toEqual([]);
  });

  it('names the root Root without a title, and inline objects after their key', () => {
    const { model } = read({
      type: 'object',
      properties: {
        home_address: { type: 'object', properties: { city: { type: 'string' } } },
        tools: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' } } } },
      },
    });
    expect(model.shapes.map((item) => item.name)).toEqual(['Root', 'HomeAddress', 'Tool']);
  });

  it('uses the title of an inline object as its name', () => {
    const { model } = read({
      type: 'object',
      properties: { a: { title: 'Place', type: 'object', properties: { x: { type: 'number' } } } },
    });
    expect(model.shapes.map((item) => item.name)).toEqual(['Root', 'Place']);
  });

  it('reads an object without type from its properties, an array from its items', () => {
    const { model } = read({
      properties: { list: { items: { type: 'boolean' } }, any: {} },
    });
    expect(types(model, 'Root')).toEqual({
      list: { kind: 'array', item: { kind: 'boolean' } },
      any: { kind: 'unknown', reason: { kind: 'any' } },
    });
  });

  it('turns nullable: true (OpenAPI 3.0) into a nullable type', () => {
    const { model } = read({
      type: 'object',
      properties: { a: { type: 'string', nullable: true } },
    });
    expect(types(model, 'Root')['a']).toEqual(NULLABLE({ kind: 'string' }));
  });

  it('gives integers their size from format, minimum and maximum', () => {
    const { model } = read({
      type: 'object',
      properties: {
        small: { type: 'integer', minimum: 0, maximum: 100 },
        long: { type: 'integer', format: 'int64' },
        big: { type: 'integer', maximum: 3_000_000_000 },
        low: { type: 'integer', exclusiveMinimum: -3_000_000_000 },
        huge: { type: 'integer', maximum: 1e20 },
        float: { type: 'number', format: 'float' },
      },
    });
    expect(types(model, 'Root')).toEqual({
      small: { kind: 'integer' },
      long: { kind: 'integer', range: 'int64' },
      big: { kind: 'integer', range: 'int64' },
      low: { kind: 'integer', range: 'int64' },
      huge: { kind: 'integer', range: 'big' },
      float: { kind: 'number', precision: 'single' },
    });
  });

  it('turns a typed additionalProperties into a dictionary', () => {
    const { model } = read({
      type: 'object',
      properties: {
        scores: { type: 'object', additionalProperties: { type: 'number' } },
        loose: { type: 'object' },
        open: { type: 'object', additionalProperties: true },
      },
    });
    expect(types(model, 'Root')).toEqual({
      scores: { kind: 'map', value: { kind: 'number' } },
      loose: { kind: 'map', value: { kind: 'unknown', reason: { kind: 'any' } } },
      open: { kind: 'map', value: { kind: 'unknown', reason: { kind: 'any' } } },
    });
  });

  it('keeps the properties and says so when additionalProperties is typed too', () => {
    const { model, losses } = read({
      type: 'object',
      properties: { a: { type: 'string' } },
      additionalProperties: { type: 'number' },
    });
    expect(types(model, 'Root')).toEqual({ a: { kind: 'string' } });
    expect(losses).toEqual([{ kind: 'keyword', name: 'additionalProperties' }]);
  });

  it('reads a string enum as an enumeration, null among its values as nullable', () => {
    const { model, counts } = read({
      type: 'object',
      properties: {
        status: { enum: ['new', 'paid'] },
        level: { type: ['string', 'null'], enum: ['low', 'high', null] },
      },
    });
    const status = model.enums.find((item) => item.name === 'Status');
    expect(status?.values).toEqual(['new', 'paid']);
    expect(types(model, 'Root')['status']).toEqual({ kind: 'enum', enumeration: status });
    const level = model.enums.find((item) => item.name === 'Level');
    if (level === undefined) throw new Error('no Level');
    expect(level.values).toEqual(['low', 'high']);
    expect(types(model, 'Root')['level']).toEqual(NULLABLE({ kind: 'enum', enumeration: level }));
    expect(counts.enum).toBe(2);
  });

  it('reads an enum of numbers or a const by the type of their values', () => {
    const { model } = read({
      type: 'object',
      properties: {
        code: { enum: [1, 2, 3] },
        ratio: { enum: [0.5, 1] },
        mixed: { enum: [1, 'a'] },
        kind: { const: 'circle' },
        flag: { const: true },
        nothing: { const: null },
        list: { const: [1] },
        thing: { const: { a: 1 } },
      },
    });
    expect(types(model, 'Root')).toEqual({
      code: { kind: 'integer' },
      ratio: { kind: 'number' },
      mixed: { kind: 'union', members: [{ kind: 'integer' }, { kind: 'string' }], declared: true },
      kind: { kind: 'string' },
      flag: { kind: 'boolean' },
      nothing: { kind: 'null' },
      list: { kind: 'array', item: { kind: 'unknown', reason: { kind: 'any' } } },
      thing: { kind: 'map', value: { kind: 'unknown', reason: { kind: 'any' } } },
    });
  });

  it('keeps the value the schema gives for the example JSON (spec 2.3)', () => {
    const { model } = read({
      type: 'object',
      properties: {
        a: { type: 'string', examples: ['first', 'second'], default: 'no' },
        b: { type: 'integer', default: 7 },
        c: { const: 'circle' },
        d: { enum: [3, 4] },
        e: { type: 'string' },
        f: { $ref: '#/$defs/named' },
      },
      $defs: { named: { type: 'string', examples: ['from the definition'] } },
    });
    const examples = Object.fromEntries(
      shape(model, 'Root').fields.map((field) => [field.key, field.example]),
    );
    expect(examples).toMatchObject({
      a: { kind: 'string', value: 'first' },
      b: { kind: 'number', raw: '7' },
      c: { kind: 'string', value: 'circle' },
      d: { kind: 'number', raw: '3' },
      e: undefined,
      f: { kind: 'string', value: 'from the definition' },
    });
  });

  it('writes a union for oneOf and anyOf, null as nullable', () => {
    const { model, losses } = read({
      type: 'object',
      properties: {
        id: { oneOf: [{ type: 'string' }, { type: 'integer' }] },
        maybe: { anyOf: [{ $ref: '#/$defs/Pet' }, { type: 'null' }] },
        pet: { oneOf: [{ $ref: '#/$defs/Pet' }, { $ref: '#/$defs/Car' }] },
      },
      $defs: {
        Pet: { type: 'object', properties: { name: { type: 'string' } } },
        Car: { type: 'object', properties: { wheels: { type: 'integer' } } },
      },
    });
    const pet = shape(model, 'Pet');
    const car = shape(model, 'Car');
    expect(types(model, 'Root')).toEqual({
      id: { kind: 'union', members: [{ kind: 'string' }, { kind: 'integer' }], declared: true },
      maybe: NULLABLE({ kind: 'object', shape: pet }),
      pet: {
        kind: 'union',
        members: [
          { kind: 'object', shape: pet },
          { kind: 'object', shape: car },
        ],
        declared: true,
      },
    });
    expect(losses).toEqual([]);
  });

  it('reads prefixItems as a list of their union, and says so', () => {
    const { model, losses } = read({
      type: 'object',
      properties: {
        point: { type: 'array', prefixItems: [{ type: 'number' }, { type: 'number' }] },
        pair: { type: 'array', prefixItems: [{ type: 'string' }, { type: 'integer' }] },
        old: { type: 'array', items: [{ type: 'string' }] },
        bare: { type: 'array' },
      },
    });
    expect(types(model, 'Root')).toEqual({
      point: { kind: 'array', item: { kind: 'number' } },
      pair: {
        kind: 'array',
        item: { kind: 'union', members: [{ kind: 'string' }, { kind: 'integer' }], declared: true },
      },
      old: { kind: 'array', item: { kind: 'string' } },
      bare: { kind: 'array', item: { kind: 'unknown', reason: { kind: 'any' } } },
    });
    expect(losses).toEqual([
      { kind: 'keyword', name: 'prefixItems' },
      { kind: 'keyword', name: 'items' },
    ]);
  });

  it('follows a one-member allOf without a word', () => {
    const { model, losses } = read({
      type: 'object',
      properties: { pet: { allOf: [{ $ref: '#/$defs/Pet' }], description: 'The pet' } },
      $defs: { Pet: { type: 'object', properties: { name: { type: 'string' } } } },
    });
    expect(types(model, 'Root')['pet']).toEqual({ kind: 'object', shape: shape(model, 'Pet') });
    expect(losses).toEqual([]);
  });

  it('reads a root that is no object: a list, a text', () => {
    const list = read({
      type: 'array',
      items: { $ref: '#/definitions/Item' },
      definitions: { Item: { type: 'object', properties: { n: { type: 'integer' } } } },
    });
    expect(list.model.root).toEqual({
      kind: 'array',
      item: { kind: 'object', shape: shape(list.model, 'Item') },
    });
    const text = read({ title: 'Code', type: 'string', format: 'uuid' });
    expect(text.model).toEqual({
      root: { kind: 'string', format: 'uuid' },
      shapes: [],
      enums: [],
      rootName: 'Code',
    });
    expect(text.counts.type).toBe(1);
  });

  it('reads a file of definitions only: every one, the first unused one as main type', () => {
    const { model } = read({
      $defs: {
        Order: {
          type: 'object',
          properties: { lines: { type: 'array', items: { $ref: '#/$defs/Line' } } },
        },
        Line: { type: 'object', properties: { sku: { type: 'string' } } },
        Status: { enum: ['new', 'paid'] },
      },
    });
    expect(model.rootName).toBe('Order');
    expect(model.shapes.map((item) => item.name)).toEqual(['Order', 'Line']);
    expect(model.enums.map((item) => item.name)).toEqual(['Status']);
  });
});

describe('JsonSchemaReader: references', () => {
  it('follows $defs, definitions and escaped pointers', () => {
    const { model } = read({
      type: 'object',
      properties: {
        a: { $ref: '#/$defs/a~1b' },
        b: { $ref: '#/definitions/t~0x' },
        c: { $ref: '#/$defs/with%20space' },
        d: { $ref: '#/properties/a' },
      },
      $defs: {
        'a/b': { type: 'object', properties: { x: { type: 'string' } } },
        'with space': { type: 'integer' },
      },
      definitions: { 't~x': { type: 'object', properties: { y: { type: 'string' } } } },
    });
    expect(types(model, 'Root')).toEqual({
      a: { kind: 'object', shape: shape(model, 'AB') },
      b: { kind: 'object', shape: shape(model, 'TX') },
      c: { kind: 'integer' },
      d: { kind: 'object', shape: shape(model, 'AB') },
    });
  });

  it('turns circular references into recursive classes', () => {
    const { model } = read({
      title: 'Node',
      type: 'object',
      properties: {
        children: { type: 'array', items: { $ref: '#' } },
        parent: { $ref: '#/$defs/Parent' },
      },
      $defs: {
        Parent: { type: 'object', properties: { child: { $ref: '#/$defs/Child' } } },
        Child: { type: 'object', properties: { parent: { $ref: '#/$defs/Parent' } } },
      },
    });
    const node = shape(model, 'Node');
    const parent = shape(model, 'Parent');
    const child = shape(model, 'Child');
    expect(types(model, 'Node')['children']).toEqual({
      kind: 'array',
      item: { kind: 'object', shape: node },
    });
    expect(types(model, 'Parent')['child']).toEqual({ kind: 'object', shape: child });
    expect(types(model, 'Child')['parent']).toEqual({ kind: 'object', shape: parent });
    expect(model.shapes.map((item) => item.name)).toEqual(['Node', 'Parent', 'Child']);
  });

  it('stops on references that only point at each other', () => {
    const { model, losses } = read({
      type: 'object',
      properties: { a: { $ref: '#/$defs/A' } },
      $defs: { A: { $ref: '#/$defs/B' }, B: { $ref: '#/$defs/A' } },
    });
    expect(types(model, 'Root')['a']).toEqual({
      kind: 'unknown',
      reason: { kind: 'unsupported' },
    });
    expect(losses.length).toBeGreaterThan(0);
  });

  it('never loads an external reference and says so (E12)', () => {
    const { model, losses } = read({
      type: 'object',
      properties: {
        a: { $ref: 'https://example.com/schema.json' },
        b: { $ref: 'other.json#/x' },
      },
    });
    expect(types(model, 'Root')['a']).toEqual({
      kind: 'unknown',
      reason: { kind: 'unsupported' },
    });
    expect(losses).toEqual([
      { kind: 'unfollowed-ref', name: 'https://example.com/schema.json' },
      { kind: 'unfollowed-ref', name: 'other.json#/x' },
    ]);
  });

  it('keeps a reference that points nowhere as an unknown type', () => {
    const { model, losses } = read({
      type: 'object',
      properties: { a: { $ref: '#/$defs/Missing' }, b: { $ref: '#anchor' } },
    });
    expect(types(model, 'Root')['a']).toEqual({
      kind: 'unknown',
      reason: { kind: 'missing', name: 'Missing' },
    });
    expect(losses).toEqual([
      { kind: 'missing-ref', name: '#/$defs/Missing' },
      { kind: 'unfollowed-ref', name: '#anchor' },
    ]);
  });

  it('defuses a bomb of references: each one is written once', () => {
    const defs: Record<string, unknown> = {};
    for (let index = 0; index < 40; index += 1) {
      const next = `#/$defs/d${String(index + 1)}`;
      defs[`d${String(index)}`] = {
        type: 'object',
        properties: { a: { $ref: next }, b: { $ref: next }, c: { $ref: next } },
      };
    }
    defs['d40'] = { type: 'string' };
    const started = Date.now();
    const { model } = read({ $ref: '#/$defs/d0', $defs: defs });
    expect(model.shapes).toHaveLength(40);
    expect(Date.now() - started).toBeLessThan(timeLimit(2_000));
  });

  it('refuses references that unfold into types too large to write', () => {
    const defs: Record<string, unknown> = {};
    for (let index = 0; index < 20; index += 1) {
      const next = { $ref: `#/$defs/d${String(index + 1)}` };
      defs[`d${String(index)}`] = {
        anyOf: [
          next,
          { type: 'array', items: next },
          { type: 'object', additionalProperties: next },
        ],
      };
    }
    defs['d20'] = { type: 'string' };
    const started = Date.now();
    expect(
      readError({ type: 'object', properties: { a: { $ref: '#/$defs/d0' } }, $defs: defs }).code,
    ).toBe('too-complex');
    expect(Date.now() - started).toBeLessThan(timeLimit(2_000));
  });
});

describe('JsonSchemaReader: what it does not read (E11)', () => {
  it('converts without the keywords it does not read, and names them', () => {
    const { model, losses } = read({
      type: 'object',
      properties: {
        a: { type: 'string', not: { const: 'x' } },
        b: {
          type: 'object',
          properties: { x: { type: 'string' } },
          patternProperties: { '^y': { type: 'string' } },
          dependentSchemas: { x: {} },
        },
        c: { allOf: [{ type: 'string' }, { minLength: 2 }] },
      },
      if: { properties: { a: { const: 'x' } } },
      then: { required: ['b'] },
      else: {},
    });
    expect(types(model, 'Root')['a']).toEqual({ kind: 'string' });
    expect(types(model, 'Root')['c']).toEqual({
      kind: 'unknown',
      reason: { kind: 'unsupported' },
    });
    expect(losses.map((loss) => ('name' in loss ? loss.name : ''))).toEqual([
      'if',
      'then',
      'else',
      'not',
      'patternProperties',
      'dependentSchemas',
      'allOf',
    ]);
  });
});

describe('JsonSchemaReader: alternatives beside a structure', () => {
  it('keeps the properties and names oneOf and anyOf left aside', () => {
    const { model, losses } = read({
      type: 'object',
      properties: { a: { type: 'string' } },
      oneOf: [{ required: ['a'] }],
      anyOf: [{ required: ['a'] }],
    });
    expect(types(model, 'Root')).toEqual({ a: { kind: 'string' } });
    expect(losses).toEqual([
      { kind: 'keyword', name: 'oneOf' },
      { kind: 'keyword', name: 'anyOf' },
    ]);
  });

  it('counts enumerations among the types written', () => {
    const properties: Record<string, unknown> = {};
    for (let index = 0; index < 12; index += 1)
      properties[`p${String(index)}`] = { enum: ['a', 'b'] };
    expect(readError({ type: 'object', properties }, { ...LIMITS, maxClasses: 10 }).code).toBe(
      'too-many-classes',
    );
  });
});

describe('JsonSchemaReader: invalid schemas', () => {
  it('says where a broken JSON breaks', () => {
    const error = readError('{"type": "object",');
    expect(error.code).toBe('invalid-json');
    expect(error.details.issue?.line).toBe(1);
  });

  it('refuses a root that is no object', () => {
    expect(readError('[1, 2]').code).toBe('invalid-schema');
    expect(readError('"string"').code).toBe('invalid-schema');
  });

  it('refuses a type no schema has, and names it', () => {
    const error = readError({ type: 'object', properties: { a: { type: 'strng' } } });
    expect(error.code).toBe('invalid-schema');
    expect(error.details.name).toBe('strng');
    expect(readError({ type: 5 }).code).toBe('invalid-schema');
    expect(readError({ type: 'object', properties: { a: 5 } }).code).toBe('invalid-schema');
    expect(readError({ type: 'object', properties: [] }).code).toBe('invalid-schema');
  });

  it('cuts a long unknown type name', () => {
    expect(readError({ type: 'x'.repeat(500) }).details.name).toHaveLength(40);
  });

  it('finds nothing to convert in an empty schema', () => {
    expect(readError({}).code).toBe('no-declaration');
    expect(readError({ $schema: 'https://json-schema.org/draft/2020-12/schema' }).code).toBe(
      'no-declaration',
    );
  });
});

describe('JsonSchemaReader: limits and traps (spec § 5)', () => {
  it('refuses a schema nested too deep', () => {
    let schema: unknown = { type: 'string' };
    for (let index = 0; index < 70; index += 1) schema = { type: 'array', items: schema };
    expect(readError(schema).code).toBe('too-deep');
  });

  it('refuses too many classes and too many fields', () => {
    const many: Record<string, unknown> = {};
    for (let index = 0; index < 12; index += 1) {
      many[`p${String(index)}`] = { type: 'object', properties: { x: { type: 'string' } } };
    }
    expect(
      readError({ type: 'object', properties: many }, { ...LIMITS, maxClasses: 10 }).code,
    ).toBe('too-many-classes');
    expect(readError({ type: 'object', properties: many }, { ...LIMITS, maxFields: 10 }).code).toBe(
      'too-many-fields',
    );
  });

  it('keeps __proto__ and constructor as fields and names, polluting nothing', () => {
    const { model } = read(
      '{"type":"object","properties":{"__proto__":{"type":"object","properties":{"polluted":{"type":"boolean"}}},' +
        '"constructor":{"$ref":"#/$defs/__proto__"}},"$defs":{"__proto__":{"type":"string"}}}',
    );
    expect(Object.keys(types(model, 'Root'))).toEqual(['__proto__', 'constructor']);
    expect(types(model, 'Root')['constructor']).toEqual({ kind: 'string' });
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
    expect(model.shapes.map((item) => item.name)).toEqual(['Root', 'Proto']);
  });
});

describe('JsonSchemaReader: integer bounds', () => {
  const integer = (bounds: string): TypeRef =>
    types(read(`{"type":"object","properties":{"n":{"type":"integer",${bounds}}}}`).model, 'Root')[
      'n'
    ] as TypeRef;

  it('keeps an int for the bounds of a 32-bit integer', () => {
    expect(integer('"minimum":-2147483648')).toEqual({ kind: 'integer' });
    expect(integer('"maximum":2147483647')).toEqual({ kind: 'integer' });
    expect(integer('"exclusiveMaximum":2147483648')).toEqual({ kind: 'integer' });
    expect(integer('"exclusiveMinimum":-2147483649')).toEqual({ kind: 'integer' });
    expect(integer('"maximum":2147483647.5')).toEqual({ kind: 'integer' });
  });

  it('takes a long one past 32 bits', () => {
    expect(integer('"minimum":-2147483649')).toEqual({ kind: 'integer', range: 'int64' });
    expect(integer('"maximum":2147483648')).toEqual({ kind: 'integer', range: 'int64' });
    expect(integer('"exclusiveMaximum":2147483649')).toEqual({ kind: 'integer', range: 'int64' });
  });

  it('keeps a long for the bounds of a 64-bit integer', () => {
    expect(integer('"maximum":9223372036854775807')).toEqual({ kind: 'integer', range: 'int64' });
    expect(integer('"format":"int64","maximum":9223372036854775807')).toEqual({
      kind: 'integer',
      range: 'int64',
    });
    expect(integer('"minimum":-9223372036854775808')).toEqual({ kind: 'integer', range: 'int64' });
    expect(integer('"exclusiveMaximum":9223372036854775808')).toEqual({
      kind: 'integer',
      range: 'int64',
    });
  });

  it('takes a big integer past 64 bits', () => {
    expect(integer('"maximum":9223372036854775808')).toEqual({ kind: 'integer', range: 'big' });
    expect(integer('"minimum":-9223372036854775809')).toEqual({ kind: 'integer', range: 'big' });
    expect(integer('"maximum":1e20')).toEqual({ kind: 'integer', range: 'big' });
    expect(integer('"maximum":1e400')).toEqual({ kind: 'integer', range: 'big' });
  });
});

describe('JsonSchemaReader: files of definitions', () => {
  it('reads a root of type object without properties as definitions only', () => {
    const { model } = read({
      type: 'object',
      $defs: { Point: { type: 'object', properties: { x: { type: 'number' } } } },
    });
    expect(model.rootName).toBe('Point');
    expect(model.root).toEqual({ kind: 'object', shape: shape(model, 'Point') });
  });

  it('keeps a root of type object with a typed additionalProperties as a dictionary', () => {
    const { model } = read({
      type: 'object',
      additionalProperties: { type: 'string' },
      $defs: { Point: { type: 'object', properties: { x: { type: 'number' } } } },
    });
    expect(model.root).toEqual({ kind: 'map', value: { kind: 'string' } });
  });

  it('writes an enum or an alias when the definitions hold no class', () => {
    const colors = read({ $defs: { Color: { enum: ['red', 'green'] } } }).model;
    expect(colors.rootName).toBe('Color');
    expect(colors.root).toMatchObject({ kind: 'enum', enumeration: { name: 'Color' } });
    const id = read({ $defs: { Id: { type: 'string' } } }).model;
    expect(id.rootName).toBe('Id');
    expect(id.root).toEqual({ kind: 'string' });
  });
});

describe('JsonSchemaReader: review fixes', () => {
  it('says the keywords beside a $ref that change the type', () => {
    const { model, losses } = read({
      type: 'object',
      properties: {
        a: { $ref: '#/$defs/A', properties: { extra: { type: 'string' } }, description: 'kept' },
      },
      $defs: { A: { type: 'string' } },
    });
    expect(types(model, 'Root')['a']).toEqual({ kind: 'string' });
    expect(losses).toEqual([{ kind: 'keyword', name: 'properties' }]);
  });

  it('resolves many references in linear time', () => {
    const schema = (count: number): string => {
      const defs = Array.from({ length: count }, (_, index) => `"d${String(index)}":{}`);
      const refs = Array.from(
        { length: count },
        (_, index) => `{"$ref":"#/$defs/d${String(index)}"}`,
      );
      return `{"type":"object","properties":{"a":{"anyOf":[${refs.join(',')}]}},"$defs":{${defs.join(',')}}}`;
    };
    const limits = { ...LIMITS, maxClasses: 100_000 };
    // The best of three readings: the first warms the compiler up, and the tests running
    // beside this one slow any single reading down.
    const best = (text: string): number => {
      let fastest = Infinity;
      for (let run = 0; run < 3; run += 1) {
        const started = performance.now();
        read(text, limits);
        fastest = Math.min(fastest, performance.now() - started);
      }
      return fastest;
    };
    const small = best(schema(10_000));
    const large = best(schema(40_000));
    // Four times the references: about four times the time (a quadratic walk gives 16, and
    // took 15 s on the large one). About 0.4 s alone; the bound leaves room for coverage.
    expect(large / small).toBeLessThan(8);
    expect(large).toBeLessThan(timeLimit(3_000));
  }, 30_000);

  it('follows a long chain of aliases: only real nesting counts as depth', () => {
    const defs: Record<string, unknown> = {};
    for (let index = 0; index < 100; index += 1) {
      defs[`A${String(index)}`] = { $ref: `#/$defs/A${String(index + 1)}` };
    }
    defs['A100'] = { type: 'string' };
    const { model } = read({
      type: 'object',
      properties: { x: { $ref: '#/$defs/A0' } },
      $defs: defs,
    });
    expect(types(model, 'Root')['x']).toEqual({ kind: 'string' });
  });

  it('refuses an endless chain of aliases as too complex, not too deep', () => {
    const defs: Record<string, unknown> = {};
    for (let index = 0; index < 5_000; index += 1) {
      defs[`A${String(index)}`] = { $ref: `#/$defs/A${String(index + 1)}` };
    }
    defs['A5000'] = { type: 'string' };
    expect(
      readError({ type: 'object', properties: { x: { $ref: '#/$defs/A0' } }, $defs: defs }).code,
    ).toBe('too-complex');
  });

  it('keeps the value the schema gives at the root and for the items of a list', () => {
    const { model } = read({
      type: 'object',
      properties: {
        tags: { type: 'array', items: { type: 'string', examples: ['red'] } },
        grid: { type: 'array', items: { type: 'array', items: { type: 'integer', default: 3 } } },
      },
      examples: [{ tags: ['blue'] }],
    });
    expect(model.example).toMatchObject({
      kind: 'object',
      entries: [{ key: 'tags', value: { kind: 'array' } }],
    });
    const fields = shape(model, 'Root').fields;
    expect(fields[0]?.example).toMatchObject({
      kind: 'array',
      items: [{ kind: 'string', value: 'red' }],
    });
    expect(fields[1]?.example).toMatchObject({
      kind: 'array',
      items: [{ kind: 'array', items: [{ kind: 'number', raw: '3' }] }],
    });
    const list = read({ type: 'array', items: { type: 'string', const: 'x' } }).model;
    expect(list.example).toMatchObject({ kind: 'array', items: [{ kind: 'string', value: 'x' }] });
  });

  it('reads a nullable enum of one text as a nullable string', () => {
    const { model } = read({
      type: 'object',
      properties: { a: { enum: ['a', null] }, b: { enum: ['a'] } },
    });
    expect(types(model, 'Root')).toEqual({
      a: NULLABLE({ kind: 'string' }),
      b: { kind: 'string' },
    });
    expect(model.enums).toEqual([]);
  });

  it('finds no type in a root that is true', () => {
    expect(readError('true').code).toBe('no-declaration');
    expect(readError('false').code).toBe('no-declaration');
  });

  it('says a missing definition and an anchor apart', () => {
    const { losses } = read({
      type: 'object',
      properties: { a: { $ref: '#/$defs/Nope' }, b: { $ref: '#anchor' } },
    });
    expect(losses).toEqual([
      { kind: 'missing-ref', name: '#/$defs/Nope' },
      { kind: 'unfollowed-ref', name: '#anchor' },
    ]);
  });

  it('names the root after the name asked when it has no title', () => {
    const named = new JsonSchemaReader().read(
      JSON.stringify({ type: 'object', properties: { a: { type: 'string' } } }),
      { ...SOURCE_READ_DEFAULTS, rootName: 'Invoice' },
      LIMITS,
    );
    expect(named.model.rootName).toBe('Invoice');
    const titled = new JsonSchemaReader().read(
      JSON.stringify({ title: 'Order', type: 'object', properties: { a: { type: 'string' } } }),
      { ...SOURCE_READ_DEFAULTS, rootName: 'Invoice' },
      LIMITS,
    );
    expect(titled.model.rootName).toBe('Order');
  });
});
