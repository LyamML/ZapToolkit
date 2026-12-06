import { describe, expect, it } from 'vitest';

import type { TypeRef } from '../TypeModel';
import { DeclarationModelBuilder, union } from './DeclarationModelBuilder';
import {
  LineIndex,
  LossLog,
  SourceReadError,
  type Declaration,
  type TypeExpr,
} from './Declarations';

const LIMITS = { maxDepth: 64, maxClasses: 500, maxFields: 2_000 };
const STRING: TypeRef = { kind: 'string' };
const type = (ref: TypeRef): TypeExpr => ({ kind: 'type', type: ref });
const named = (name: string): TypeExpr => ({ kind: 'named', name });

function build(declarations: readonly Declaration[], limits = LIMITS) {
  const losses = new LossLog();
  const model = new DeclarationModelBuilder(losses, limits).build(declarations);
  return { model, losses: losses.losses };
}

describe('DeclarationModelBuilder', () => {
  it('replaces an alias by its type, and stops on an alias of itself', () => {
    const { model, losses } = build([
      { kind: 'alias', name: 'Id', type: type(STRING) },
      { kind: 'alias', name: 'Loop', type: { kind: 'array', item: named('Loop') } },
      {
        kind: 'class',
        name: 'User',
        fields: [
          { key: 'id', type: named('Id'), optional: false },
          { key: 'loop', type: named('Loop'), optional: false },
          { key: 'again', type: named('Id'), optional: true },
        ],
      },
    ]);
    expect(model.shapes[0]?.fields.map((field) => field.type)).toEqual([
      STRING,
      { kind: 'array', item: { kind: 'unknown', reason: { kind: 'unsupported' } } },
      STRING,
    ]);
    expect(losses).toEqual([{ kind: 'unsupported', name: 'Loop' }]);
  });

  it('keeps the first of two declarations with the same name', () => {
    const { model } = build([
      { kind: 'class', name: 'A', fields: [{ key: 'a', type: type(STRING), optional: false }] },
      { kind: 'class', name: 'A', fields: [] },
      { kind: 'enum', name: 'E', values: ['X'] },
      { kind: 'enum', name: 'E', values: ['Y'] },
      { kind: 'alias', name: 'T', type: type(STRING) },
      { kind: 'alias', name: 'T', type: type({ kind: 'boolean' }) },
    ]);
    expect(model.shapes).toHaveLength(1);
    expect(model.enums).toEqual([{ name: 'E', values: ['X'] }]);
  });

  it('writes an enum with no value as a string', () => {
    const { model } = build([
      { kind: 'enum', name: 'Empty', values: [] },
      { kind: 'class', name: 'A', fields: [{ key: 'e', type: named('Empty'), optional: false }] },
    ]);
    expect(model.enums).toEqual([]);
    expect(model.shapes[0]?.fields[0]?.type).toEqual(STRING);
  });

  it('takes as main type the first class no other one uses', () => {
    const { model } = build([
      { kind: 'class', name: 'Line', fields: [] },
      { kind: 'alias', name: 'Lines', type: { kind: 'array', item: named('Line') } },
      {
        kind: 'class',
        name: 'Order',
        fields: [{ key: 'l', type: named('Lines'), optional: false }],
      },
    ]);
    expect(model.rootName).toBe('Order');
    expect(model.shapes.map((shape) => shape.name)).toEqual(['Order', 'Line']);
  });

  it('takes the first class when each one is used by another', () => {
    const { model } = build([
      { kind: 'class', name: 'A', fields: [{ key: 'b', type: named('B'), optional: false }] },
      { kind: 'class', name: 'B', fields: [{ key: 'a', type: named('A'), optional: false }] },
    ]);
    expect(model.rootName).toBe('A');
  });

  it('finds no declaration without a class', () => {
    expect(() => build([{ kind: 'enum', name: 'E', values: ['X'] }])).toThrow(SourceReadError);
  });

  it('keeps to the depth through aliases', () => {
    const chain: Declaration[] = Array.from({ length: 100 }, (_, index) => ({
      kind: 'alias',
      name: `T${String(index)}`,
      type: { kind: 'array', item: named(`T${String(index + 1)}`) },
    }));
    chain.push({
      kind: 'class',
      name: 'A',
      fields: [{ key: 'a', type: named('T0'), optional: false }],
    });
    expect(() => build(chain)).toThrow(expect.objectContaining({ code: 'too-deep' }));
  });

  it('counts the fields taken from parents in the limit', () => {
    const fields = Array.from({ length: 6 }, (_, index) => ({
      key: `f${String(index)}`,
      type: type(STRING),
      optional: false,
    }));
    const declarations: Declaration[] = [
      { kind: 'class', name: 'A', fields },
      { kind: 'class', name: 'B', parent: 'A', fields: [] },
    ];
    expect(() => build(declarations, { ...LIMITS, maxFields: 10 })).toThrow(
      expect.objectContaining({ code: 'too-many-fields', details: { count: 11 } }),
    );
  });
});

describe('union', () => {
  it('flattens, keeps each type once and puts null last', () => {
    const shape = { name: 'A', fields: [] };
    expect(
      union([
        { kind: 'null' },
        STRING,
        { kind: 'union', members: [STRING, { kind: 'integer' }] },
        { kind: 'object', shape },
        { kind: 'object', shape },
      ]),
    ).toEqual({
      kind: 'union',
      members: [STRING, { kind: 'integer' }, { kind: 'object', shape }, { kind: 'null' }],
      declared: true,
    });
    expect(union([STRING, STRING])).toEqual(STRING);
    expect(union([{ kind: 'null' }])).toEqual({ kind: 'null' });
    expect(union([])).toEqual({ kind: 'unknown', reason: { kind: 'unsupported' } });
  });
});

describe('LossLog and LineIndex', () => {
  it('says each loss once, up to a thousand', () => {
    const log = new LossLog();
    log.add({ kind: 'method', name: 'a' });
    log.add({ kind: 'method', name: 'a' });
    log.add({ kind: 'annotation', name: 'a' });
    log.add({ kind: 'unreadable', line: 3 });
    log.add({ kind: 'unreadable', line: 3 });
    expect(log.losses).toHaveLength(3);
    for (let index = 0; index < 2_000; index += 1) log.add({ kind: 'method', name: String(index) });
    expect(log.losses).toHaveLength(1_000);
  });

  it('turns offsets into lines and columns', () => {
    const index = new LineIndex('ab\ncd\n\nef');
    expect(index.position(0)).toEqual({ line: 1, column: 1 });
    expect(index.position(2)).toEqual({ line: 1, column: 3 });
    expect(index.position(3)).toEqual({ line: 2, column: 1 });
    expect(index.position(6)).toEqual({ line: 3, column: 1 });
    expect(index.position(8)).toEqual({ line: 4, column: 2 });
  });
});
