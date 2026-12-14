import { CfworkerSchemaValidator, draftOf, externalRef } from './CfworkerSchemaValidator';
import type { JsonNode } from './JsonNode';
import { analyzeJson } from './JsonParser';
import { timeLimit } from '../../test-timing';

function parse(text: string): JsonNode {
  const analysis = analyzeJson(text);
  if (analysis.status !== 'valid') {
    throw new Error('invalid');
  }
  return analysis.root;
}

const schema = parse(
  JSON.stringify({
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    required: ['project', 'tools'],
    properties: {
      project: { type: 'string' },
      tools: { type: 'array', items: { $ref: '#/$defs/tool' } },
    },
    $defs: {
      tool: {
        type: 'object',
        required: ['id', 'name'],
        additionalProperties: false,
        properties: {
          id: { type: 'string', minLength: 2, pattern: '^[a-z-]+$' },
          name: { type: 'string' },
          family: { enum: ['pdf', 'images', 'data'] },
          note: { type: 'string' },
          count: { type: 'integer', minimum: 1 },
          site: { type: 'string', format: 'uri' },
          kind: { anyOf: [{ const: 'a' }, { const: 'b' }] },
        },
      },
    },
  }),
);

describe('CfworkerSchemaValidator', () => {
  const validator = new CfworkerSchemaValidator();

  it('says when a document follows the schema, and which draft it read', () => {
    const report = validator.validate(
      parse('{"project": "Zap", "tools": [{"id": "qr", "name": "QR"}]}'),
      schema,
    );

    expect(report).toEqual({
      valid: true,
      draft: '2020-12',
      draftFromSchema: true,
      issues: [],
      total: 0,
    });
  });

  it('lists each broken rule once, with its path, its details and its place in the text', () => {
    const text =
      '{"tools": [{"id": "Q", "family": "everyday", "note": null, "count": 0, "extra": 1, "site": "no uri", "kind": "c"}]}';
    const report = validator.validate(parse(text), schema);
    const byKeyword = Object.fromEntries(report.issues.map((issue) => [issue.keyword, issue]));

    expect(report.valid).toBe(false);
    expect(report.issues.map((issue) => issue.keyword).sort()).toEqual(
      [
        'additional',
        'anyOf',
        'enum',
        'format',
        'minLength',
        'minimum',
        'pattern',
        'required',
        'required',
        'type',
      ].sort(),
    );
    expect(byKeyword['enum']).toMatchObject({
      location: ['tools', 0, 'family'],
      params: { values: ['pdf', 'images', 'data'], value: 'everyday' },
      offset: text.indexOf('"everyday"'),
    });
    expect(byKeyword['type']).toMatchObject({
      location: ['tools', 0, 'note'],
      params: { expected: ['string'], actual: 'null' },
    });
    expect(byKeyword['additional']).toMatchObject({
      location: ['tools', 0, 'extra'],
      params: { key: 'extra' },
    });
    expect(byKeyword['minLength']?.params).toEqual({ limit: 2 });
    expect(byKeyword['minimum']?.params).toEqual({ limit: 1 });
    expect(byKeyword['pattern']?.params).toEqual({ pattern: '^[a-z-]+$' });
    expect(byKeyword['format']?.params).toEqual({ format: 'uri' });
    expect(
      report.issues
        .filter((issue) => issue.keyword === 'required')
        .map((issue) => issue.params.key)
        .sort(),
    ).toEqual(['name', 'project']);
    expect(report.total).toBe(report.issues.length);
  });

  it('keeps 200 errors and counts the rest', () => {
    const many = parse(
      JSON.stringify({
        project: 'Zap',
        tools: Array.from({ length: 300 }, () => ({ id: 'ok', name: 1 })),
      }),
    );

    const report = validator.validate(many, schema);

    expect(report.issues).toHaveLength(200);
    expect(report.total).toBe(300);
  });

  it('goes through 50 000 errors quickly, alternatives kept apart', () => {
    const many = parse(JSON.stringify(Array.from({ length: 50_000 }, (_, n) => n)));
    const choice = parse('{"items": {"anyOf": [{"type": "string"}, {"type": "boolean"}]}}');
    const start = performance.now();

    const report = validator.validate(many, choice);

    expect(performance.now() - start).toBeLessThan(timeLimit(3_000));
    expect(report.total).toBe(50_000);
    expect(report.issues).toHaveLength(200);
    expect(report.issues.every((issue) => issue.keyword === 'anyOf')).toBe(true);
  });

  it('reads 2020-12 when the schema names no draft', () => {
    expect(validator.validate(parse('1'), parse('{"type": "number"}'))).toMatchObject({
      draft: '2020-12',
      draftFromSchema: false,
    });
    expect(validator.validate(parse('1'), parse('true')).valid).toBe(true);
  });

  it('never loads an external reference', () => {
    expect(() =>
      validator.validate(parse('1'), parse('{"items": [{"$ref": "https://example.com/s.json"}]}')),
    ).toThrow(expect.objectContaining({ code: 'external-ref', ref: 'https://example.com/s.json' }));
  });

  it('refuses a schema that is not an object or a boolean, or a broken one', () => {
    expect(() => validator.validate(parse('1'), parse('[]'))).toThrow(
      expect.objectContaining({ code: 'schema-invalid' }),
    );
    expect(() => validator.validate(parse('1'), parse('{"$ref": "#/nowhere"}'))).toThrow(
      expect.objectContaining({ code: 'schema-invalid' }),
    );
    expect(() => validator.validate(parse('1'), parse('{"$ref": "#/%ZZ"}'))).toThrow(
      expect.objectContaining({ code: 'schema-invalid' }),
    );
  });

  it('names a schema that refers to itself without end', () => {
    expect(() => validator.validate(parse('1'), parse('{"$ref": "#"}'))).toThrow(
      expect.objectContaining({ code: 'schema-loop' }),
    );
  });

  it('keeps __proto__ keys as keys', () => {
    const report = validator.validate(
      parse('{"__proto__": 1}'),
      parse('{"properties": {"__proto__": {"type": "string"}}}'),
    );

    expect(report.issues[0]).toMatchObject({ keyword: 'type', location: ['__proto__'] });
    expect(({} as Record<string, unknown>)['type']).toBeUndefined();
  });
});

describe('schema helpers', () => {
  it('reads the draft from $schema', () => {
    expect(draftOf(parse('{"$schema": "http://json-schema.org/draft-07/schema#"}'))).toBe('7');
    expect(draftOf(parse('{"$schema": "http://json-schema.org/draft-04/schema#"}'))).toBe('4');
    expect(draftOf(parse('{"$schema": "https://json-schema.org/draft/2019-09/schema"}'))).toBe(
      '2019-09',
    );
    expect(draftOf(parse('{"$schema": "other"}'))).toBeUndefined();
    expect(draftOf(parse('true'))).toBeUndefined();
  });

  it('finds external references anywhere', () => {
    expect(externalRef(parse('{"a": {"$ref": "#/b"}, "c": [{"$ref": "file.json"}]}'))).toBe(
      'file.json',
    );
    expect(externalRef(parse('{"$ref": "#"}'))).toBeUndefined();
  });

  it('looks for references only where a schema can be, not in values', () => {
    const values =
      '{"enum": [{"$ref": "a.json"}], "const": {"$ref": "b.json"}, "examples": [{"$ref": "c.json"}], "default": {"$ref": "d.json"}}';
    expect(externalRef(parse(values))).toBeUndefined();
    expect(
      externalRef(parse('{"properties": {"default": {"$ref": "e.json"}, "enum": {"$ref": "#"}}}')),
    ).toBe('e.json');
  });
});
