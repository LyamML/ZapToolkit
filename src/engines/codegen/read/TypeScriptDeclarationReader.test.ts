import { describe, expect, it } from 'vitest';

import { ExampleEmitter, EXAMPLE_DEFAULTS } from '../ExampleEmitter';
import { JavaEmitter, JAVA_DEFAULTS } from '../JavaEmitter';
import { JsonSchemaEmitter, JSON_SCHEMA_DEFAULTS } from '../JsonSchemaEmitter';
import type { EnumType, ObjectShape, TypeModel, TypeRef } from '../TypeModel';
import { ZodEmitter, ZOD_DEFAULTS } from '../ZodEmitter';
import { SOURCE_READ_DEFAULTS, SourceReadError } from './Declarations';
import { TypeScriptDeclarationReader } from './TypeScriptDeclarationReader';
import { CfworkerSchemaValidator } from '../../json/CfworkerSchemaValidator';
import { analyzeJson } from '../../json/JsonParser';

const LIMITS = { maxDepth: 64, maxClasses: 500, maxFields: 2_000 };

function read(text: string) {
  return new TypeScriptDeclarationReader().read(text, SOURCE_READ_DEFAULTS, LIMITS);
}

function shape(model: TypeModel, name: string): ObjectShape {
  const found = model.shapes.find((candidate) => candidate.name === name);
  if (found === undefined) throw new Error(`no ${name}`);
  return found;
}

function enumNamed(model: TypeModel, name: string): EnumType {
  const found = model.enums.find((candidate) => candidate.name === name);
  if (found === undefined) throw new Error(`no ${name}`);
  return found;
}

function types(model: TypeModel, name: string): Record<string, TypeRef> {
  return Object.fromEntries(shape(model, name).fields.map((field) => [field.key, field.type]));
}

function readError(text: string): SourceReadError {
  try {
    read(text);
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

const USER_TS = `export interface User {
  id: number;
  email: string;
  "full-name"?: string | null;
  tags: string[];
  scores: Array<number>;
  points: Record<string, number>;
  role: Role;
  address: { city: string; zip?: string };
  createdAt: Date;
  friends: User[];
}

export type Role = "admin" | "member";
`;

describe('TypeScriptDeclarationReader (spec A11)', () => {
  it('reads interfaces, optional keys, unions, arrays, records and literals', () => {
    const { model, counts, losses } = read(USER_TS);
    expect(counts).toEqual({ class: 0, record: 0, interface: 1, type: 1, enum: 0 });
    expect(losses).toEqual([]);
    expect(model.rootName).toBe('User');
    const role = enumNamed(model, 'Role');
    expect(role.values).toEqual(['admin', 'member']);
    const user = shape(model, 'User');
    expect(types(model, 'User')).toEqual({
      id: { kind: 'number' },
      email: { kind: 'string' },
      'full-name': NULLABLE({ kind: 'string' }),
      tags: { kind: 'array', item: { kind: 'string' } },
      scores: { kind: 'array', item: { kind: 'number' } },
      points: { kind: 'map', value: { kind: 'number' } },
      role: { kind: 'enum', enumeration: role },
      address: { kind: 'object', shape: shape(model, 'Address') },
      createdAt: { kind: 'string', format: 'date-time' },
      friends: { kind: 'array', item: { kind: 'object', shape: user } },
    });
    expect(user.fields.find((field) => field.key === 'full-name')?.optional).toBe(true);
    expect(shape(model, 'Address').fields.map((field) => [field.key, field.optional])).toEqual([
      ['city', false],
      ['zip', true],
    ]);
  });

  it('writes Java from TypeScript, with the enum', () => {
    const { model } = read(USER_TS);
    const [file] = new JavaEmitter().emitFiles(model, { ...JAVA_DEFAULTS, accessors: false });
    expect(file?.content).toContain('private List<User> friends;');
    expect(file?.content).toContain('public enum Role {');
  });

  it('reads type aliases, enums, classes and namespaces', () => {
    const { model, losses, counts } = read(`type Id = string;
      type Point = { x: number; y: number };
      enum Color { Red = "red", Green = "green" }
      enum Level { Low, High = 3 }
      declare class Shape { id: Id; static count: number; #secret: string; color: Color;
        level: Level; at: Shapes.Point; constructor(); area(): number; }
      class Circle extends Shape { radius: number; }`);
    expect(counts).toEqual({ class: 2, record: 0, interface: 0, type: 2, enum: 2 });
    expect(model.rootName).toBe('Circle');
    expect(types(model, 'Circle')).toEqual({
      id: { kind: 'string' },
      color: { kind: 'enum', enumeration: { name: 'Color', values: ['red', 'green'] } },
      level: { kind: 'number' },
      at: { kind: 'object', shape: shape(model, 'Point') },
      radius: { kind: 'number' },
    });
    expect(losses).toEqual([{ kind: 'method', name: 'area' }]);
  });

  it('reads literal types, tuples, sets, maps, dictionaries and inline enums', () => {
    const { model } = read(`interface A {
      kind: "circle"; one: 1; half: 0.5; yes: true; big: bigint; tuple: [string, number];
      set: Set<string>; map: Map<string, boolean>; dict: { [key: string]: number };
      status: "on" | "off" | null; nums: 1 | 2; list: (string | number)[];
      read: ReadonlyArray<string>; fixed: Readonly<B>; any: any; text: \`id-\${string}\`;
      inner: { status: "a" | "b" };
    }
    interface B { status: string }`);
    const status = enumNamed(model, 'Status');
    expect(types(model, 'A')).toEqual({
      kind: { kind: 'string' },
      one: { kind: 'integer' },
      half: { kind: 'number' },
      yes: { kind: 'boolean' },
      big: { kind: 'integer', range: 'big' },
      tuple: {
        kind: 'array',
        item: { kind: 'union', members: [{ kind: 'string' }, { kind: 'number' }], declared: true },
      },
      set: { kind: 'array', item: { kind: 'string' } },
      map: { kind: 'map', value: { kind: 'boolean' } },
      dict: { kind: 'map', value: { kind: 'number' } },
      status: NULLABLE({ kind: 'enum', enumeration: status }),
      nums: { kind: 'integer' },
      list: {
        kind: 'array',
        item: { kind: 'union', members: [{ kind: 'string' }, { kind: 'number' }], declared: true },
      },
      read: { kind: 'array', item: { kind: 'string' } },
      fixed: { kind: 'object', shape: shape(model, 'B') },
      any: { kind: 'unknown', reason: { kind: 'any' } },
      text: { kind: 'string' },
      inner: { kind: 'object', shape: shape(model, 'Inner') },
    });
    expect(model.enums.map((item) => item.name)).toEqual(['Status', 'Status2']);
  });

  it('writes computed types as unknown, and says them (spec A11)', () => {
    const { model, losses } = read(`interface A {
      a: Partial<B>; b: keyof B; c: typeof x; d: B & C; e: () => void; f: B["k"];
      g: B extends C ? D : E; h: Promise<string>; i: Missing; j: never;
      method(): void; [key: string]: unknown;
    }
    interface B { k: string }`);
    const unknown = { kind: 'unknown', reason: { kind: 'unsupported' } };
    const fields = types(model, 'A');
    for (const key of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'j']) {
      expect(fields[key]).toEqual(unknown);
    }
    expect(fields.i).toEqual({ kind: 'unknown', reason: { kind: 'missing', name: 'Missing' } });
    expect(losses).toEqual([
      { kind: 'unsupported', name: 'Partial<B>' },
      { kind: 'unsupported', name: 'keyof B' },
      { kind: 'unsupported', name: 'typeof x' },
      { kind: 'unsupported', name: 'B & C' },
      { kind: 'unsupported', name: '() => void' },
      { kind: 'unsupported', name: 'B["k"]' },
      { kind: 'unsupported', name: 'B extends C ? D : E' },
      { kind: 'unsupported', name: 'Promise<string>' },
      { kind: 'method', name: 'method' },
      { kind: 'unsupported', name: '[key: string]: unknown' },
      { kind: 'unknown-type', name: 'Missing' },
    ]);
  });

  it('writes type parameters as unknown, and reads a generic of the input', () => {
    const { model, losses } = read(`interface Page<T> { items: T[]; total: number }
      interface Users { page: Page<User>; }
      interface User extends Named, Dated { id: number }
      interface Named { name: string }
      interface Dated { at: Date }`);
    expect(types(model, 'Page').items).toEqual({
      kind: 'array',
      item: { kind: 'unknown', reason: { kind: 'parameter', name: 'T', bound: true } },
    });
    expect(types(model, 'Users').page).toEqual({
      kind: 'object',
      shape: shape(model, 'Page'),
      arguments: [{ kind: 'object', shape: shape(model, 'User') }],
    });
    expect(shape(model, 'User').fields.map((field) => field.key)).toEqual(['name', 'at', 'id']);
    expect(losses).toEqual([{ kind: 'generic', name: 'T' }]);
    expect(model.rootName).toBe('Users');
  });

  it('leaves a broken member out and reads the rest (spec A12)', () => {
    const { model, losses } = read('interface A {\n  a: string;\n  b?: ;\n  c: number;\n}');
    expect(shape(model, 'A').fields.map((field) => field.key)).toEqual(['a', 'c']);
    expect(losses).toEqual([{ kind: 'unreadable', line: 3 }]);
  });

  it('finds no declaration, or says where it is broken (E8)', () => {
    expect(readError('const a = 1; function f() {}').code).toBe('no-declaration');
    expect(readError('type A = "x" | "y";').code).toBe('no-declaration');
    expect(readError('enum E { A }').code).toBe('no-declaration');
    const broken = readError('import x from "y";\nexport default interface D {}');
    expect(broken.code).toBe('invalid-source');
    expect(broken.details.position).toEqual({ line: 2, column: 26 });
  });

  it('keeps to the depth', () => {
    const deep = `interface A { a: ${'Array<'.repeat(100)}string${' >'.repeat(100)} }`;
    expect(readError(deep).code).toBe('too-deep');
    const nested = `interface A { a: ${'{ a: '.repeat(100)}string${' }'.repeat(100)} }`;
    expect(readError(nested).code).toBe('too-deep');
  });

  it('reads hostile keys as keys', () => {
    const { model } = read(
      String.raw`interface A { "__proto__": string; "a\"b": number; 'c\u0041': boolean; 1: string }`,
    );
    expect(shape(model, 'A').fields.map((field) => field.key)).toEqual([
      '__proto__',
      'a"b',
      'cA',
      '1',
    ]);
  });

  it('goes there and back: TypeScript, JSON Schema, and an example that it accepts', () => {
    const { model } = read(USER_TS);
    const [schemaFile] = new JsonSchemaEmitter().emitFiles(model, JSON_SCHEMA_DEFAULTS);
    const [exampleFile] = new ExampleEmitter().emitFiles(model, EXAMPLE_DEFAULTS);
    const schema = analyzeJson(schemaFile?.content ?? '');
    const example = analyzeJson(exampleFile?.content ?? '');
    if (schema.status !== 'valid' || example.status !== 'valid') throw new Error('invalid JSON');
    const report = new CfworkerSchemaValidator().validate(example.root, schema.root);
    expect(report.issues).toEqual([]);
    expect(report.valid).toBe(true);
  });

  it('writes Zod for a type that holds itself', () => {
    const { model } = read(
      'interface Node { label: string; children: Node[]; parent: Node | null }',
    );
    const [file] = new ZodEmitter().emitFiles(model, ZOD_DEFAULTS);
    expect(file?.content).toContain('  get children() {\n    return z.array(NodeSchema);\n  },');
  });
});
