import { describe, expect, it } from 'vitest';

import { EXAMPLE_LIMITS, ExampleSampler, type ExampleOptions } from './ExampleSampler';
import { sampleOf } from './testSample';
import { timeLimit } from '../../test-timing';

const OPTIONS: ExampleOptions = {
  properties: 'required',
  arrayItems: 1,
  words: { text: 'text', email: 'name@example.com' },
  now: new Date('2026-12-05T15:30:00Z'),
};

function example(schema: string, options: Partial<ExampleOptions> = {}): unknown {
  return JSON.parse(new ExampleSampler({ ...OPTIONS, ...options }).sample(sampleOf(schema)).text);
}

describe('ExampleSampler', () => {
  it('writes the required properties only by default', () => {
    const schema =
      '{"type": "object", "required": ["id"], "properties": {"id": {"type": "string"}, "n": {"type": "integer"}}}';
    expect(example(schema)).toEqual({ id: 'text' });
    expect(example(schema, { properties: 'all' })).toEqual({ id: 'text', n: 0 });
  });

  it('fills a required key that has no property', () => {
    expect(example('{"type": "object", "required": ["x"]}')).toEqual({ x: 'text' });
  });

  it('writes a neutral value per type', () => {
    expect(example('{"type": "boolean"}')).toBe(true);
    expect(example('{"type": "null"}')).toBeNull();
    expect(example('{"type": "number"}')).toBe(0);
    expect(example('{"type": "string"}')).toBe('text');
    expect(example('{}')).toBe('text');
    expect(example('true')).toBeNull();
  });

  it('uses examples, default, const and enum first', () => {
    expect(example('{"type": "string", "examples": ["ex"], "default": "def"}')).toBe('ex');
    expect(example('{"type": "string", "default": "def"}')).toBe('def');
    expect(example('{"const": {"a": [1, null]}}')).toEqual({ a: [1, null] });
    expect(example('{"enum": ["pdf", "images"]}')).toBe('pdf');
  });

  it('respects number bounds and steps', () => {
    expect(example('{"type": "integer", "minimum": 3}')).toBe(3);
    expect(example('{"type": "integer", "maximum": -2}')).toBe(-2);
    expect(example('{"type": "integer", "exclusiveMinimum": 4}')).toBe(5);
    expect(example('{"type": "integer", "exclusiveMaximum": -4}')).toBe(-5);
    expect(example('{"type": "number", "minimum": 1.5}')).toBe(1.5);
    expect(example('{"type": "integer", "minimum": 1.2}')).toBe(2);
    expect(example('{"type": "integer", "minimum": 7, "multipleOf": 5}')).toBe(10);
    expect(example('{"minimum": 2}')).toBe(2);
  });

  it('respects string lengths and formats', () => {
    expect(example('{"type": "string", "minLength": 10}')).toBe('texttexttext');
    expect(example('{"type": "string", "maxLength": 2}')).toBe('te');
    expect(example('{"type": "string", "format": "email"}')).toBe('name@example.com');
    expect(example('{"type": "string", "format": "date"}')).toBe('2026-12-05');
    expect(example('{"type": "string", "format": "date-time"}')).toBe('2026-12-05T00:00:00Z');
    expect(example('{"type": "string", "format": "uri"}')).toBe('https://example.com');
    expect(example('{"type": "string", "format": "uuid"}')).toBe(
      '00000000-0000-4000-8000-000000000000',
    );
    expect(example('{"type": "string", "format": "toString"}')).toBe('text');
  });

  it('writes arrays with the asked number of items', () => {
    expect(example('{"type": "array", "items": {"type": "integer"}}')).toEqual([0]);
    expect(example('{"type": "array", "items": {"type": "integer"}}', { arrayItems: 2 })).toEqual([
      0, 0,
    ]);
    expect(example('{"type": "array", "minItems": 3, "items": {"type": "boolean"}}')).toEqual([
      true,
      true,
      true,
    ]);
    expect(example('{"type": "array", "maxItems": 0, "items": {"type": "boolean"}}')).toEqual([]);
    expect(example('{"items": {"type": "null"}}')).toEqual([null]);
  });

  it('writes tuples from prefixItems', () => {
    expect(
      example(
        '{"type": "array", "minItems": 2, "prefixItems": [{"type": "integer"}, {"type": "string"}]}',
      ),
    ).toEqual([0, 'text']);
  });

  it('follows internal references and stops recursion', () => {
    const schema = `{
      "type": "object", "required": ["tool", "next"],
      "properties": {"tool": {"$ref": "#/$defs/tool"}, "next": {"$ref": "#"}, "far": {"$ref": "https://x"}},
      "$defs": {"tool": {"type": "object", "required": ["id"], "properties": {"id": {"type": "string"}}}}
    }`;
    const value = example(schema) as Record<string, unknown>;
    expect(value['tool']).toEqual({ id: 'text' });
    let depth = 0;
    let node: unknown = value;
    while (typeof node === 'object' && node !== null && 'next' in node) {
      node = (node as Record<string, unknown>)['next'];
      depth += 1;
    }
    expect(depth).toBeGreaterThan(1);
    expect(depth).toBeLessThan(12);
    expect(example('{"$ref": "https://x"}')).toBeNull();
    expect(example('{"$ref": "#/missing/0"}')).toBeNull();
  });

  it('cuts a huge example and says so', () => {
    const sampler = new ExampleSampler(OPTIONS);
    const long = sampler.sample(sampleOf('{"type": "array", "minItems": 3000000}'));
    expect(JSON.parse(long.text)).toHaveLength(EXAMPLE_LIMITS.arrayItems);
    expect(long.truncated).toBe(true);

    const wide = sampleOf(
      JSON.stringify({
        type: 'object',
        required: Array.from({ length: 12 }, (_, n) => `p${String(n)}`),
        properties: Object.fromEntries(
          Array.from({ length: 12 }, (_, n) => [`p${String(n)}`, { $ref: '#' }]),
        ),
      }),
    );
    const start = performance.now();
    const cut = sampler.sample(wide);
    expect(performance.now() - start).toBeLessThan(timeLimit(1_000));
    expect(cut.truncated).toBe(true);
    expect(cut.text.length).toBeLessThan(3_000_000);

    expect(sampler.sample(sampleOf('{"type": "string", "minLength": 1000000000}'))).toMatchObject({
      truncated: true,
    });
    expect(sampler.sample(sampleOf('{"type": "string", "minLength": 9}')).truncated).toBe(false);
  });

  it('writes a long minimum length at once', () => {
    const start = performance.now();
    const text = example('{"type": "string", "minLength": 1000}') as string;
    expect(Array.from(text).length).toBe(1000);
    expect(performance.now() - start).toBeLessThan(timeLimit(200));
  });

  it('treats a broken escape in a pointer as a missing target', () => {
    expect(example('{"$ref": "#/%ZZ"}')).toBeNull();
  });

  it('resolves pointers into arrays and escaped names', () => {
    expect(example('{"$ref": "#/$defs/a~1b/0", "$defs": {"a/b": [{"type": "boolean"}]}}')).toBe(
      true,
    );
  });

  it('takes the first choice of anyOf and oneOf', () => {
    expect(example('{"anyOf": [{"type": "integer"}, {"type": "string"}]}')).toBe(0);
    expect(example('{"oneOf": [{"type": "boolean"}]}')).toBe(true);
  });

  it('merges allOf objects, or keeps the first value', () => {
    expect(
      example(
        '{"allOf": [{"type": "object", "required": ["a"]}, {"type": "object", "required": ["b"]}]}',
      ),
    ).toEqual({ a: 'text', b: 'text' });
    expect(example('{"allOf": [{"type": "integer"}, {"type": "object"}]}')).toBe(0);
  });

  it('picks the first non-null type of a list', () => {
    expect(example('{"type": ["null", "integer"]}')).toBe(0);
    expect(example('{"type": ["null"]}')).toBeNull();
  });

  it('keeps a __proto__ property as a property', () => {
    const { text } = new ExampleSampler(OPTIONS).sample(
      sampleOf(
        '{"type": "object", "required": ["__proto__"], "properties": {"__proto__": {"type": "integer"}}}',
      ),
    );
    expect(text).toBe('{\n  "__proto__": 0\n}');
    expect(({} as Record<string, unknown>)['type']).toBeUndefined();
  });

  it('gives the same example every time', () => {
    const schema = '{"type": "object", "required": ["a"], "properties": {"a": {"type": "string"}}}';
    expect(example(schema)).toEqual(example(schema));
  });
});
