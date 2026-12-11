import { describe, expect, it } from 'vitest';

import { EXAMPLE_DEFAULTS, ExampleEmitter, type ExampleOptions } from './ExampleEmitter';
import { guessValue } from './FieldValueGuesser';
import { field, nullable, object, openShape, orderModel } from './testModels';
import type { TypeModel, TypeRef } from './TypeModel';

function example(model: TypeModel, options: Partial<ExampleOptions> = {}): string {
  const [file] = new ExampleEmitter().emitFiles(model, { ...EXAMPLE_DEFAULTS, ...options });
  return file?.content ?? '';
}

const STRING: TypeRef = { kind: 'string' };
const INTEGER: TypeRef = { kind: 'integer' };
const NUMBER: TypeRef = { kind: 'number' };
const BOOLEAN: TypeRef = { kind: 'boolean' };

describe('guessValue (spec 2.8)', () => {
  it('guesses from the words of the name', () => {
    expect(guessValue('id', INTEGER)).toEqual({ number: '1' });
    expect(guessValue('id', NUMBER)).toEqual({ number: '1.0' });
    expect(guessValue('userId', STRING)).toBe('3f1c2a9e-5b7d-4c8e-9a6f-1d2e3f4a5b6c');
    expect(guessValue('customer_email', STRING)).toBe('jeanne@example.com');
    expect(guessValue('firstName', STRING)).toBe('Jeanne');
    expect(guessValue('last_name', STRING)).toBe('Martin');
    expect(guessValue('name', STRING)).toBe('Jeanne Martin');
    expect(guessValue('fullName', STRING)).toBe('Jeanne Martin');
    expect(guessValue('phone', STRING)).toBe('+33 6 39 98 00 00');
    expect(guessValue('tel', STRING)).toBe('+33 6 39 98 00 00');
    expect(guessValue('website', STRING)).toBe('https://example.com');
    expect(guessValue('profileUrl', STRING)).toBe('https://example.com');
    expect(guessValue('age', INTEGER)).toEqual({ number: '30' });
    expect(guessValue('unitPrice', NUMBER)).toEqual({ number: '19.9' });
    expect(guessValue('total', INTEGER)).toEqual({ number: '20' });
    expect(guessValue('qty', INTEGER)).toEqual({ number: '1' });
    expect(guessValue('currency', STRING)).toBe('EUR');
    expect(guessValue('country', STRING)).toBe('FR');
    expect(guessValue('city', STRING)).toBe('Paris');
    expect(guessValue('postal_code', STRING)).toBe('75001');
    expect(guessValue('isVip', BOOLEAN)).toBe(true);
    expect(guessValue('hasChildren', BOOLEAN)).toBe(true);
    expect(guessValue('enabled', BOOLEAN)).toBe(true);
    expect(guessValue('sku', STRING)).toBe('ABC-123');
  });

  it('falls back on the type when the name does not fit it', () => {
    expect(guessValue('email', INTEGER)).toEqual({ number: '0' });
    expect(guessValue('paid', BOOLEAN)).toBe(false);
    expect(guessValue('valid', STRING)).toBe('text');
    expect(guessValue('is', BOOLEAN)).toBe(false);
    expect(guessValue('ratio', NUMBER)).toEqual({ number: '0.0' });
    expect(guessValue('createdAt', STRING)).toBe('text');
  });

  it('writes dates, formats and enums whatever the name', () => {
    expect(guessValue('createdAt', { kind: 'string', format: 'date-time' })).toBe(
      '2026-01-15T09:30:00Z',
    );
    expect(guessValue('birthday', { kind: 'string', format: 'date' })).toBe('2026-01-15');
    expect(guessValue('contact', { kind: 'string', format: 'email' })).toBe('jeanne@example.com');
    expect(
      guessValue('status', { kind: 'enum', enumeration: { name: 'Status', values: ['NEW'] } }),
    ).toBe('NEW');
    expect(guessValue('tags', { kind: 'array', item: STRING })).toBeUndefined();
  });
});

describe('ExampleEmitter', () => {
  it('writes the example of the mockup (Java to example JSON)', () => {
    expect(example(orderModel())).toBe(
      [
        '{',
        '  "id": 1,',
        '  "created_at": "2026-01-15T09:30:00Z",',
        '  "customerEmail": "jeanne@example.com",',
        '  "status": "PENDING",',
        '  "lines": [',
        '    {',
        '      "sku": "ABC-123",',
        '      "quantity": 1,',
        '      "unitPrice": 19.9,',
        '      "ratio": 0.0,',
        '      "flag": 0',
        '    }',
        '  ],',
        '  "note": "text",',
        '  "parent": null,',
        '  "address": null,',
        '  "left": {',
        '    "right": {',
        '      "left": null',
        '    }',
        '  }',
        '}',
        '',
      ].join('\n'),
    );
  });

  it('gives the same text every time', () => {
    expect(example(orderModel())).toBe(example(orderModel()));
  });

  it('indents with tabs and writes no list item when asked', () => {
    const text = example(orderModel(), { optionalFields: 'omit', indent: 'tab', arrayItems: 0 });
    expect(text).toContain('\t"lines": [],');
    expect(text).toContain('\t"note": "text",');
    expect(text).toContain('\t"left": {\n\t\t"right": {\n\t\t\t"left": null');
  });

  it('gives every field a value, `null` only to a field that may be missing and null', () => {
    const holder = openShape('Holder');
    holder.fields.push(
      field('missing', STRING, { optional: true }),
      field('either', nullable(STRING), { optional: true }),
      field('empty', nullable(STRING)),
    );
    const model: TypeModel = { root: object(holder), shapes: [holder], enums: [], rootName: 'H' };
    expect(JSON.parse(example(model))).toEqual({ missing: 'text', either: null, empty: 'text' });
    expect(JSON.parse(example(model, { optionalFields: 'omit' }))).toEqual({
      missing: 'text',
      empty: 'text',
    });
  });

  it('writes up to five items, and four spaces', () => {
    const text = example(orderModel(), { arrayItems: 9, indent: '4' });
    expect(text.match(/"sku"/g)).toHaveLength(5);
    expect(text).toContain('\n    "id": 1,');
  });

  it('starts from the main type chosen', () => {
    const [file] = new ExampleEmitter().emitFiles(orderModel(), {
      ...EXAMPLE_DEFAULTS,
      mainType: 'Line',
    });
    expect(file?.name).toBe('Line.json');
    expect(file?.content.startsWith('{\n  "sku": "ABC-123",')).toBe(true);
  });

  it('stops a shape inside itself after three levels', () => {
    const node = openShape('Node');
    node.fields.push(
      field('label', STRING),
      field('children', { kind: 'array', item: object(node) }),
      field('next', object(node)),
    );
    const text = example({ root: object(node), shapes: [node], enums: [], rootName: 'Node' });
    expect(text.match(/"label"/g)).toHaveLength(7);
    expect(text).toContain('"children": [],');
    expect(text).toContain('"next": null');
  });

  it('writes dictionaries, unions and unknown types', () => {
    const holder = openShape('Holder');
    holder.fields.push(
      field('scores', { kind: 'map', value: INTEGER }),
      field('either', { kind: 'union', members: [STRING, INTEGER], declared: true }),
      field('maybe', nullable(STRING), { optional: false }),
      field('anything', { kind: 'unknown', reason: { kind: 'any' } }),
      field('nothing', { kind: 'union', members: [], declared: true }),
    );
    const text = example(
      { root: object(holder), shapes: [holder], enums: [], rootName: 'Holder' },
      { arrayItems: 2 },
    );
    expect(text).toContain('  "scores": {\n    "key": 0,\n    "key2": 0\n  },');
    expect(text).toContain('  "either": "text",');
    expect(text).toContain('  "maybe": "text",');
    expect(text).toContain('  "anything": null,');
    expect(text).toContain('  "nothing": null');
    expect(
      example(
        { root: object(holder), shapes: [holder], enums: [], rootName: 'Holder' },
        { arrayItems: 0 },
      ),
    ).toContain('"scores": {},');
  });

  it('escapes the keys and hides no character in the text', () => {
    const holder = openShape('Holder');
    holder.fields.push(field('a"\u202eb', STRING));
    const text = example({ root: object(holder), shapes: [holder], enums: [], rootName: 'Holder' });
    expect(text).toContain('"a\\"\\u202eb": "text"');
    expect(JSON.parse(text)).toEqual({ 'a"\u202eb': 'text' });
  });

  it('stops at 10,000 values', () => {
    let shapes = [openShape('Leaf')];
    shapes[0]?.fields.push(field('value', INTEGER));
    // Each level holds five of the level below: 5^7 objects without the limit.
    for (let level = 0; level < 7; level += 1) {
      const below = shapes[shapes.length - 1];
      if (below === undefined) break;
      const shape = openShape(`Level${String(level)}`);
      shape.fields.push(field('items', { kind: 'array', item: object(below) }));
      shapes = [...shapes, shape];
    }
    const top = shapes[shapes.length - 1];
    if (top === undefined) throw new Error('no level');
    const text = example(
      { root: object(top), shapes, enums: [], rootName: 'Top' },
      { arrayItems: 5 },
    );
    expect(() => JSON.parse(text) as unknown).not.toThrow();
    expect((text.match(/"value"/g) ?? []).length).toBeLessThan(10_000);
  });

  it('names nothing: no type name is reserved', () => {
    expect(new ExampleEmitter().naming().reserved.size).toBe(0);
  });
});

describe('ExampleEmitter: values a JSON Schema gives (spec 2.3, lot 3)', () => {
  const given = (): TypeModel => {
    const shape = openShape('Shape');
    shape.fields.push(
      field('total', NUMBER, { example: { kind: 'number', raw: '42.50' } }),
      field(
        'tags',
        { kind: 'array', item: STRING },
        {
          example: {
            kind: 'array',
            items: [
              { kind: 'string', value: 'a' },
              { kind: 'null' },
              { kind: 'boolean', value: false },
            ],
          },
        },
      ),
      field(
        'meta',
        { kind: 'map', value: STRING },
        {
          example: {
            kind: 'object',
            entries: [{ key: '__proto__', value: { kind: 'string', value: 'kept' } }],
          },
        },
      ),
      field('note', nullable(STRING), {
        optional: true,
        example: { kind: 'string', value: 'given' },
      }),
    );
    return { root: object(shape), shapes: [shape], enums: [], rootName: 'Shape' };
  };

  it('writes the value as given, numbers as written, keys as entries', () => {
    expect(JSON.parse(example(given()))).toEqual({
      total: 42.5,
      tags: ['a', null, false],
      meta: JSON.parse('{"__proto__": "kept"}') as unknown,
      note: 'given',
    });
    expect(example(given())).toContain('"total": 42.50');
  });

  it('still leaves out an optional nullable field when asked', () => {
    expect(JSON.parse(example(given(), { optionalFields: 'omit' }))).not.toHaveProperty('note');
  });
});
