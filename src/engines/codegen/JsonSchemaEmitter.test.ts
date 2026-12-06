import { describe, expect, it } from 'vitest';

import { JsonSchemaEmitter, SCHEMA_DRAFT_URL } from './JsonSchemaEmitter';
import { sampleOf } from './testSample';
import { TypeInferrer } from './TypeInferrer';
import type { Field, TypeModel } from './TypeModel';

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

  it('writes a dictionary with additionalProperties', () => {
    expect(emit('{"1": {"a": 1}, "2": {"a": 2}}')).toEqual({
      $schema: SCHEMA_DRAFT_URL,
      type: 'object',
      additionalProperties: {
        type: 'object',
        properties: { a: { type: 'integer' } },
        required: ['a'],
      },
    });
  });

  it('can leave required out and close every object', () => {
    const model = new TypeInferrer().infer(sampleOf('{"a": {"b": 1}}'), 'Root');
    const text = new JsonSchemaEmitter().emit(model, { required: false, closed: true });
    expect(JSON.parse(text)).toEqual({
      $schema: SCHEMA_DRAFT_URL,
      type: 'object',
      properties: {
        a: {
          type: 'object',
          properties: { b: { type: 'integer' } },
          additionalProperties: false,
        },
      },
      additionalProperties: false,
    });
  });

  it('writes a model whose shapes refer to themselves with $defs', () => {
    const node: { name: string; fields: Field[] } = { name: 'Node', fields: [] };
    node.fields.push(
      { key: 'label', type: { kind: 'string' }, optional: false },
      {
        key: 'children',
        type: { kind: 'array', item: { kind: 'object', shape: node } },
        optional: true,
      },
    );
    const model: TypeModel = {
      root: { kind: 'object', shape: node },
      shapes: [node],
      enums: [],
      rootName: 'Node',
    };
    expect(JSON.parse(new JsonSchemaEmitter().emit(model))).toEqual({
      $schema: SCHEMA_DRAFT_URL,
      $ref: '#/$defs/Node',
      $defs: {
        Node: {
          type: 'object',
          properties: {
            label: { type: 'string' },
            children: { type: 'array', items: { $ref: '#/$defs/Node' } },
          },
          required: ['label'],
        },
      },
    });
  });

  it('escapes hidden characters and keeps accents readable, as before lot 1', () => {
    const model = new TypeInferrer().infer(sampleOf('{"caf\u00e9\u202e": 1}'), 'Root');
    const text = new JsonSchemaEmitter().emit(model);
    expect(text).toContain('"caf\u00e9\\u202e": {');
    expect(text).not.toMatch(/[\u202e]/);
  });

  it('gives one file named after the root', () => {
    const model = new TypeInferrer().infer(sampleOf('{}'), 'Root');
    const emitter = new JsonSchemaEmitter();
    expect(emitter.emitFiles(model, emitter.defaults).map((file) => file.name)).toEqual([
      'Root.schema.json',
    ]);
    expect(emitter.naming().inference).toEqual({});
  });

  it('keeps a __proto__ key as a property', () => {
    const text = new JsonSchemaEmitter().emit(
      new TypeInferrer().infer(sampleOf('{"__proto__": 1}'), 'Root'),
    );
    expect(text).toContain('"__proto__": {');
    expect(({} as Record<string, unknown>)['type']).toBeUndefined();
  });
});
