import { describe, expect, it } from 'vitest';

import { detectSource } from './SourceDetector';
import { timeLimit } from '../../../test-timing';

const source = (language: string) => ({ kind: 'source', language });
const unsupported = (language: string) => ({ kind: 'unsupported', language });

describe('detectSource (spec 2.5)', () => {
  it('finds JSON from its first character, after comments', () => {
    expect(detectSource('  {"class": "A; B"}')).toEqual(source('json'));
    expect(detectSource('// note\n/* more */\n[1, 2]')).toEqual(source('json'));
  });

  it('finds Java: classes, records, annotations, imports', () => {
    expect(
      detectSource(`import java.util.List;\n\npublic record Order(long id, List<Line> lines) {}`),
    ).toEqual(source('java'));
    expect(
      detectSource('@Data\npublic class Customer {\n  private Long id;\n  private String name;\n}'),
    ).toEqual(source('java'));
    expect(detectSource('class A { String name; }')).toEqual(source('java'));
    expect(detectSource('public class A {}')).toEqual(source('java'));
    expect(
      detectSource('/** Doc */\nclass A {\n  private Map<String, List<Integer>> m = null;\n}'),
    ).toEqual(source('java'));
  });

  it('finds TypeScript: interfaces, types, exports, classes with typed fields', () => {
    expect(detectSource('export interface User {\n  id: number;\n  name?: string;\n}')).toEqual(
      source('typescript'),
    );
    expect(detectSource('type Status = "a" | "b";')).toEqual(source('typescript'));
    expect(detectSource('interface A extends B {}')).toEqual(source('typescript'));
    expect(detectSource('class User {\n  private id: number;\n  "full-name": string;\n}')).toEqual(
      source('typescript'),
    );
    expect(detectSource("import { z } from 'zod';\nconst a = 1;")).toEqual(source('typescript'));
    // An enum whose members are given strings is TypeScript, on one line or several.
    expect(detectSource('enum Status { New = "new" }')).toEqual(source('typescript'));
    expect(detectSource('enum Status {\n  New = "new",\n  Done = "done",\n}')).toEqual(
      source('typescript'),
    );
    expect(detectSource('enum Status { NEW, DONE }')).toEqual(source('java'));
  });

  it('names the languages Zap does not read yet', () => {
    expect(detectSource('@dataclass\nclass User:\n    id: int\n    name: str\n')).toEqual(
      unsupported('python'),
    );
    expect(detectSource('class User(BaseModel):\n    id: int')).toEqual(unsupported('python'));
    expect(detectSource('data class User(\n    val id: Long,\n    val name: String\n)')).toEqual(
      unsupported('kotlin'),
    );
    expect(detectSource('package main\n\ntype User struct {\n\tID int `json:"id"`\n}')).toEqual(
      unsupported('go'),
    );
    expect(detectSource('public class User\n{\n    public string Name { get; set; }\n}')).toEqual(
      unsupported('csharp'),
    );
    expect(detectSource('CREATE TABLE users (\n  id INT PRIMARY KEY\n);')).toEqual(
      unsupported('sql'),
    );
  });

  it('says when it cannot tell, or when there is nothing', () => {
    expect(detectSource('Bonjour, voici un texte.')).toEqual({ kind: 'unknown' });
    expect(detectSource('  \n\t\n')).toEqual({ kind: 'empty' });
    expect(detectSource('// only a comment')).toEqual({ kind: 'empty' });
  });

  it('looks at the first 64 KB only', () => {
    const text = `${'x\n'.repeat(40_000)}export interface A { a: string }`;
    expect(detectSource(text)).toEqual({ kind: 'unknown' });
  });

  it('answers quickly on hostile input (ReDoS)', () => {
    const hostile = [
      `${'a'.repeat(100_000)}!`,
      'public '.repeat(20_000),
      `List<${'List<'.repeat(20_000)}`,
      `{ ${' '.repeat(50_000)}get`,
      `a${' '.repeat(50_000)}:`,
      `"${'a'.repeat(50_000)}`,
      `type A<${'<'.repeat(50_000)}`,
      `import ${'a '.repeat(30_000)}`,
      ` ${'\n'.repeat(70_000)}`,
    ];
    for (const text of hostile) {
      const start = performance.now();
      detectSource(text);
      expect(performance.now() - start).toBeLessThan(timeLimit(200));
    }
  });
});

describe('detectSource: JSON Schema (spec 2.5, lot 3)', () => {
  it('finds a schema by $schema, or by properties, $defs or definitions with type object', () => {
    expect(detectSource('{"$schema": "https://json-schema.org/draft/2020-12/schema"}')).toEqual(
      source('json-schema'),
    );
    expect(detectSource('{\n  "type": "object",\n  "properties": {"a": {}}\n}')).toEqual(
      source('json-schema'),
    );
    expect(detectSource('{"$defs": {"A": {"type": "string"}}, "type": "object"}')).toEqual(
      source('json-schema'),
    );
    expect(detectSource('{"definitions": {}, "type": "object"}')).toEqual(source('json-schema'));
  });

  it('finds a schema being typed, a brace missing', () => {
    expect(detectSource('{\n  "$schema": "https://json-schema.org/dr')).toEqual(
      source('json-schema'),
    );
    expect(detectSource('{"type": "object", "properties": {"a": {"type": "str')).toEqual(
      source('json-schema'),
    );
  });

  it('leaves a JSON that only looks like one: keys deeper down, another type, a list', () => {
    expect(detectSource('{"data": {"$schema": "x", "type": "object", "properties": {}}}')).toEqual(
      source('json'),
    );
    expect(detectSource('{"type": "array", "properties": {}}')).toEqual(source('json'));
    expect(detectSource('{"properties": {"type": "object"}}')).toEqual(source('json'));
    expect(detectSource('{"type": "object"}')).toEqual(source('json'));
    expect(detectSource('[{"$schema": "x"}]')).toEqual(source('json'));
    expect(detectSource('{"a\\"": "$schema", "b": ["$schema"]}')).toEqual(source('json'));
    expect(detectSource('{"type": ["object"], "properties": {}}')).toEqual(source('json'));
  });

  it('reads escaped keys as written', () => {
    expect(detectSource('{"\\u0024schema": "x"}')).toEqual(source('json'));
    expect(detectSource('{"$sch\\ema": "x"}')).toEqual(source('json-schema'));
  });

  it('answers quickly on a hostile schema', () => {
    const hostile = [
      `{${'"a":{'.repeat(30_000)}`,
      `{"${'\\'.repeat(60_000)}`,
      `{${'"k":"v",'.repeat(10_000)}"type":"object"`,
    ];
    for (const text of hostile) {
      const start = performance.now();
      detectSource(text);
      expect(performance.now() - start).toBeLessThan(timeLimit(200));
    }
  });
});
