import { describe, expect, it } from 'vitest';

import { nameModel } from './ModelNaming';
import { RESERVED_NAMES } from './NameResolver';
import type { EnumType, Field, TypeModel } from './TypeModel';

/** A model as a reader of Java gives it: `Node` (a DOM name in TypeScript) holds itself. */
function javaModel(): TypeModel {
  const status: EnumType = { name: 'Status', values: ['ACTIVE'] };
  const node: { name: string; fields: Field[] } = { name: 'Node', fields: [] };
  const con: { name: string; fields: Field[] } = { name: 'Con', fields: [] };
  node.fields.push(
    { key: 'full_name', sourceName: 'fullName', type: { kind: 'string' }, optional: false },
    { key: 'next', type: { kind: 'object', shape: node }, optional: true },
    { key: 'status', type: { kind: 'enum', enumeration: status }, optional: false },
    {
      key: 'all',
      type: {
        kind: 'union',
        members: [
          { kind: 'array', item: { kind: 'object', shape: con } },
          { kind: 'map', value: { kind: 'null' } },
        ],
        declared: true,
      },
      optional: false,
    },
  );
  return {
    root: { kind: 'object', shape: node },
    shapes: [node, con],
    enums: [status],
    rootName: 'Node',
  };
}

describe('nameModel', () => {
  it('renames a type the target reserves, and keeps the cycle', () => {
    const model = nameModel(javaModel(), RESERVED_NAMES.typescript, {
      fileSafeNames: false,
      fieldNames: 'json',
    });
    const [node] = model.shapes;
    expect(model.rootName).toBe('Node2');
    expect(node?.name).toBe('Node2');
    const next = node?.fields[1]?.type;
    expect(next?.kind === 'object' && next.shape).toBe(node);
    expect(model.root).toEqual({ kind: 'object', shape: node });
    expect(node?.fields[0]).toEqual({
      key: 'full_name',
      sourceName: 'fullName',
      type: { kind: 'string' },
      optional: false,
    });
    expect(model.enums[0]?.name).toBe('Status');
    expect(node?.fields[2]?.type).toEqual({ kind: 'enum', enumeration: model.enums[0] });
  });

  it('keeps a Windows device name out of a file name', () => {
    const model = nameModel(javaModel(), RESERVED_NAMES.java, {
      fileSafeNames: true,
      fieldNames: 'json',
    });
    expect(model.shapes.map((shape) => shape.name)).toEqual(['Node', 'Con2']);
    const all = model.shapes[0]?.fields[3]?.type;
    expect(all?.kind === 'union' && all.declared).toBe(true);
    expect(all?.kind === 'union' && all.members[0]).toEqual({
      kind: 'array',
      item: { kind: 'object', shape: model.shapes[1] },
    });
  });

  it('writes the names of the code as keys when asked', () => {
    const model = nameModel(javaModel(), new Set(), { fileSafeNames: false, fieldNames: 'source' });
    expect(model.shapes[0]?.fields.map((field) => field.key)).toEqual([
      'fullName',
      'next',
      'status',
      'all',
    ]);
    expect(model.shapes[0]?.fields[0]).not.toHaveProperty('sourceName');
  });

  it('names a root that is no object apart from the shapes', () => {
    const model = nameModel(
      { root: { kind: 'string' }, shapes: [], enums: [], rootName: 'String' },
      RESERVED_NAMES.typescript,
      { fileSafeNames: false, fieldNames: 'json' },
    );
    expect(model.rootName).toBe('String2');
  });
});
