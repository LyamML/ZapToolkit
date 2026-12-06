import { describe, expect, it } from 'vitest';

import { sampleOf } from './testSample';
import { TypeInferrer } from './TypeInferrer';
import type { Field, TypeModel } from './TypeModel';
import { ZOD_DEFAULTS, ZodEmitter, type ZodOptions } from './ZodEmitter';

function emit(json: string, options: Partial<ZodOptions> = {}): string {
  const emitter = new ZodEmitter();
  const naming = emitter.naming();
  const model = new TypeInferrer(naming.reserved, naming.inference).infer(sampleOf(json), 'Root');
  const files = emitter.emitFiles(model, { ...ZOD_DEFAULTS, ...options });
  expect(files.map((file) => file.name)).toEqual(['Root.schema.ts']);
  return files[0]?.content ?? '';
}

describe('ZodEmitter', () => {
  it('names its language', () => {
    const emitter = new ZodEmitter();
    expect(emitter.language).toBe('zod');
    expect(emitter.defaults).toEqual({ inferTypes: true, dates: 'string' });
    expect(emitter.naming().reserved.has('Promise')).toBe(true);
  });

  it('writes schemas children first, with their types', () => {
    expect(
      emit(
        '{"project": "Zap", "released_on": "2026-12-05", "author": {"site": "https://lyamml.fr"}, "tools": [{"id": 1}, {"id": 2, "aliases": ["a"]}]}',
      ),
    ).toBe(`import { z } from 'zod';

export const AuthorSchema = z.object({
  site: z.string().url(),
});
export type Author = z.infer<typeof AuthorSchema>;

export const ToolSchema = z.object({
  id: z.number().int(),
  aliases: z.array(z.string()).optional(),
});
export type Tool = z.infer<typeof ToolSchema>;

export const RootSchema = z.object({
  project: z.string(),
  released_on: z.string().date(),
  author: AuthorSchema,
  tools: z.array(ToolSchema),
});
export type Root = z.infer<typeof RootSchema>;
`);
  });

  it('writes nullable values, unions, records and loose types', () => {
    expect(
      emit(
        '[{"a": 1.5, "b": null, "c": [1, "x", null], "d": {"1": true}, "e": [], "f": "a@b.fr", "g": "2026-12-05T10:00:00Z", "h": "123e4567-e89b-12d3-a456-426614174000"}, {"a": null}]',
        { inferTypes: false },
      ),
    ).toBe(`import { z } from 'zod';

export const RootItemSchema = z.object({
  a: z.number().nullable(),
  b: z.null().optional(), // No value in the sample to tell this type from.
  c: z.array(z.union([z.number().int(), z.string()]).nullable()).optional(), // Values of several types in the sample.
  d: z.record(z.string(), z.boolean()).optional(),
  e: z.array(z.unknown()).optional(), // No value in the sample to tell this type from.
  f: z.string().email().optional(),
  g: z.string().datetime({ offset: true }).optional(),
  h: z.guid().optional(),
});

export const RootSchema = z.array(RootItemSchema);
`);
  });

  it('can turn dates into Date objects', () => {
    const code = emit('{"a": "2026-12-05", "b": "2026-12-05T10:00:00Z"}', { dates: 'coerce' });
    expect(code).toContain('  a: z.coerce.date(),\n  b: z.coerce.date(),');
  });

  it('writes an empty object and a primitive root', () => {
    expect(emit('{}', { inferTypes: false })).toBe(
      "import { z } from 'zod';\n\nexport const RootSchema = z.object({});\n",
    );
    expect(emit('"x"')).toContain(
      'export const RootSchema = z.string();\nexport type Root = z.infer<typeof RootSchema>;\n',
    );
  });

  it('reaches a shape that refers to itself through a getter (Zod 4)', () => {
    const node: { name: string; fields: Field[] } = { name: 'Node', fields: [] };
    node.fields.push({
      key: 'children',
      type: { kind: 'array', item: { kind: 'object', shape: node } },
      optional: false,
    });
    const model: TypeModel = {
      root: { kind: 'object', shape: node },
      shapes: [node],
      enums: [],
      rootName: 'Node',
    };
    const [file] = new ZodEmitter().emitFiles(model, { ...ZOD_DEFAULTS, inferTypes: false });
    expect(file?.content).toContain('  get children() {\n    return z.array(NodeSchema);\n  },');
    expect(file?.content).not.toContain('z.lazy');
  });

  it('writes a __proto__ key as a key, not as the prototype', () => {
    expect(emit('{"__proto__": 1}')).toContain('  ["__proto__"]: z.number().int(),');
  });

  it('quotes and escapes hostile keys', () => {
    const keys = [
      '*/',
      '"',
      '\\',
      '\n',
      '\r',
      'a\u2028b',
      'a\u202eb',
      'a\u2066b',
      'a\u200bb',
      '${x}',
      '`',
      '',
      'class',
      'x'.repeat(10_000),
    ];
    const json = JSON.stringify(Object.fromEntries(keys.map((key, index) => [key, index])));
    const code = emit(json);
    expect(code).toMatch(/^[\n\x20-\x7e]*$/);
    const lines = code.split('\n').filter((line) => line.endsWith(': z.number().int(),'));
    expect(lines).toHaveLength(keys.length);
    expect(code).toContain('  "*/": z');
    expect(code).toContain('  "\\"": z');
    expect(code).toContain('  "\\\\": z');
    expect(code).toContain('  "\\n": z');
    expect(code).toContain('  "a\\u2028b": z');
    expect(code).toContain('  "${x}": z');
    expect(code).toContain('  "`": z');
    expect(code).toContain('  "": z');
    expect(code).toContain('  class: z');
  });
});
