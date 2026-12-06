import { describe, expect, it } from 'vitest';

import { CSHARP_DEFAULTS, CSharpEmitter } from './CSharpEmitter';
import { EXAMPLE_DEFAULTS, ExampleEmitter } from './ExampleEmitter';
import { GO_DEFAULTS, GoEmitter } from './GoEmitter';
import { JAVA_DEFAULTS, JavaEmitter } from './JavaEmitter';
import { KOTLIN_DEFAULTS, KotlinEmitter } from './KotlinEmitter';
import { PYTHON_DEFAULTS, PythonEmitter } from './PythonEmitter';
import { field, object, openShape } from './testModels';
import type { TypeModel, TypeRef } from './TypeModel';
import { TYPESCRIPT_DEFAULTS, TypeScriptEmitter } from './TypeScriptEmitter';
import { ZOD_DEFAULTS, ZodEmitter } from './ZodEmitter';

const T: TypeRef = { kind: 'unknown', reason: { kind: 'parameter', name: 'T', bound: true } };

/** `Users { page: Page<User> }`, `Page<T> { items: T[]; total: number }` (spec A10). */
export function pageModel(): TypeModel {
  const users = openShape('Users');
  const page = { ...openShape('Page'), parameters: ['T'] };
  const user = openShape('User');
  users.fields.push(
    field('page', { kind: 'object', shape: page, arguments: [object(user)] }),
    field('counts', { kind: 'object', shape: page, arguments: [{ kind: 'integer' }] }),
  );
  page.fields.push(
    field('items', { kind: 'array', item: T }),
    field('first', T, { optional: true }),
    field('total', { kind: 'integer' }),
  );
  user.fields.push(field('name', { kind: 'string' }));
  return { root: object(users), shapes: [users, page, user], enums: [], rootName: 'Users' };
}

function all(files: readonly { content: string }[]): string {
  return files.map((file) => file.content).join('\n');
}

describe('generic types read from code (spec A10)', () => {
  it('keeps them in TypeScript', () => {
    const code = new TypeScriptEmitter().emit(pageModel(), TYPESCRIPT_DEFAULTS);
    expect(code).toContain('export interface Page<T> {\n  items: T[];\n  first?: T;');
    expect(code).toContain('  page: Page<User>;\n  counts: Page<number>;');
    expect(code).not.toContain('type parameter');
  });

  it('keeps them in Java, arguments boxed, builder and methods included', () => {
    const options = {
      ...JAVA_DEFAULTS,
      builder: true,
      objectMethods: true,
      allArgsConstructor: true,
    };
    const code = all(new JavaEmitter().emitFiles(pageModel(), options));
    expect(code).toContain('public static class Page<T> {');
    expect(code).toContain('private List<T> items;');
    expect(code).toContain('private Page<User> page;');
    expect(code).toContain('private Page<Integer> counts;');
    expect(code).toContain('public static <T> Builder<T> builder() { return new Builder<>(); }');
    expect(code).toContain('public Page<T> build() {');
    expect(code).not.toContain('type parameter');
    const record = all(
      new JavaEmitter().emitFiles(pageModel(), { ...JAVA_DEFAULTS, style: 'record' }),
    );
    expect(record).toContain('public record Page<T>(');
  });

  it('keeps them in Kotlin and C#', () => {
    const kotlin = all(new KotlinEmitter().emitFiles(pageModel(), KOTLIN_DEFAULTS));
    expect(kotlin).toContain('data class Page<T>(');
    expect(kotlin).toContain('val items: List<T>,');
    expect(kotlin).toContain('val page: Page<User>,');
    const csharp = all(new CSharpEmitter().emitFiles(pageModel(), CSHARP_DEFAULTS));
    expect(csharp).toContain('public class Page<T>\n');
    expect(csharp).toContain('public required List<T> Items { get; set; }');
    expect(csharp).toContain('public required Page<User> Page { get; set; }');
    expect(csharp).toContain('public required Page<int> Counts { get; set; }');
  });

  it('writes an unknown type, with its note, where the target has no generics', () => {
    const go = all(new GoEmitter().emitFiles(pageModel(), GO_DEFAULTS));
    expect(go).toContain('type parameter');
    const python = all(new PythonEmitter().emitFiles(pageModel(), PYTHON_DEFAULTS));
    expect(python).toContain('Any');
    const zod = all(new ZodEmitter().emitFiles(pageModel(), ZOD_DEFAULTS));
    expect(zod).toContain('z.unknown()');
  });

  it('writes an example with the arguments in place of the parameters', () => {
    const [file] = new ExampleEmitter().emitFiles(pageModel(), EXAMPLE_DEFAULTS);
    expect(JSON.parse(file?.content ?? '')).toEqual({
      page: { items: [{ name: 'Jeanne Martin' }], first: { name: 'Jeanne Martin' }, total: 20 },
      counts: { items: [0], first: 0, total: 20 },
    });
  });
});
