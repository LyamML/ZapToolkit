import { describe, expect, it } from 'vitest';

import { JsonSchemaEmitter, SCHEMA_DRAFT_URL } from './JsonSchemaEmitter';
import { sampleOf } from './testSample';
import { TypeInferrer } from './TypeInferrer';

function emit(json: string): unknown {
  const model = new TypeInferrer().infer(sampleOf(json), 'Root');
  const text = new JsonSchemaEmitter().emit(model);
  expect(text.endsWith('}\n')).toBe(true);
  return JSON.parse(text);
}

describe('JsonSchemaEmitter', () => {
  it('names its language', () => {
    expect(new JsonSchemaEmitter().language).toBe('json-schema');
  });

  it('writes a draft 2020-12 schema of an object', () => {
    expect(emit('{"name": "Zap", "count": 2, "ratio": 0.5, "on": true, "none": null}')).toEqual({
      $schema: SCHEMA_DRAFT_URL,
      type: 'object',
      properties: {
        name: { type: 'string' },
        count: { type: 'integer' },
        ratio: { type: 'number' },
        on: { type: 'boolean' },
        none: { type: 'null' },
      },
      required: ['name', 'count', 'ratio', 'on', 'none'],
    });
  });

  it('writes items, optional keys and formats', () => {
    expect(
      emit('[{"id": 1, "site": "https://lyamml.fr"}, {"id": 2, "site": "https://a.fr", "x": 1}]'),
    ).toEqual({
      $schema: SCHEMA_DRAFT_URL,
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          site: { type: 'string', format: 'uri' },
          x: { type: 'integer' },
        },
        required: ['id', 'site'],
      },
    });
  });

  it('leaves items out for an empty array and required out when nothing is', () => {
    expect(emit('[]')).toEqual({ $schema: SCHEMA_DRAFT_URL, type: 'array' });
    expect(emit('[{"a": 1}, {"b": 2}]')).toEqual({
      $schema: SCHEMA_DRAFT_URL,
      type: 'array',
      items: {
        type: 'object',
        properties: { a: { type: 'integer' }, b: { type: 'integer' } },
      },
    });
  });

  it('writes a union of primitives as a list of types', () => {
    expect(emit('[1, "a", null]')).toEqual({
      $schema: SCHEMA_DRAFT_URL,
      type: 'array',
      items: { type: ['integer', 'string', 'null'] },
    });
  });

  it('writes other unions with anyOf', () => {
    expect(emit('[{"a": 1}, "2026-12-05", "2026-12-06"]')).toEqual({
      $schema: SCHEMA_DRAFT_URL,
      type: 'array',
      items: {
        anyOf: [
          { type: 'object', properties: { a: { type: 'integer' } }, required: ['a'] },
          { type: 'string', format: 'date' },
        ],
      },
    });
  });

  it('keeps a __proto__ key as a property', () => {
    const text = new JsonSchemaEmitter().emit(
      new TypeInferrer().infer(sampleOf('{"__proto__": 1}'), 'Root'),
    );
    expect(text).toContain('"__proto__": {');
    expect(({} as Record<string, unknown>)['type']).toBeUndefined();
  });
});
