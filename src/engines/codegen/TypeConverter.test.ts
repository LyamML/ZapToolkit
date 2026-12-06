import { describe, expect, it, vi } from 'vitest';

import { TypeInferrer } from './TypeInferrer';
import {
  CODEGEN_LIMITS,
  CodegenError,
  defaultOptions,
  READ_DEFAULTS,
  TARGET_LANGUAGES,
  targetsFor,
  usesFieldNames,
  TypeConverter,
  type ConvertRequest,
  type TargetChoice,
  type TargetLanguage,
} from './TypeConverter';
import type { ReadLoss } from './read/Declarations';

const EXAMPLE = '{"project": "Zap", "released_on": "2026-12-05", "author": {"name": "L"}}';

function request(choice: TargetChoice, text = EXAMPLE): ConvertRequest {
  return { ...choice, text, rootName: 'Root', read: READ_DEFAULTS };
}

function failure(run: () => unknown): CodegenError {
  try {
    run();
  } catch (error) {
    if (error instanceof CodegenError) return error;
  }
  throw new Error('No CodegenError');
}

describe('TypeConverter', () => {
  it('writes the example in every target of lot 1', () => {
    const converter = new TypeConverter();
    const names = targetsFor('json').map((target) => {
      const choice = { target, options: defaultOptions(target) } as TargetChoice;
      const conversion = converter.convert(request(choice));
      expect(conversion.types).toBe(2);
      expect(conversion.files[0]?.content.length).toBeGreaterThan(0);
      return conversion.files.map((file) => file.name);
    });
    expect(names).toEqual([
      ['Root.ts'],
      ['Root.java'],
      ['Root.kt'],
      ['Root.cs'],
      ['root.py'],
      ['root.go'],
      ['Root.schema.json'],
      ['Root.schema.ts'],
    ]);
  });

  it('gives the TypeScript of the JSON workshop', () => {
    const converter = new TypeConverter();
    const choice: TargetChoice = { target: 'typescript', options: defaultOptions('typescript') };
    const { files } = converter.convert(request(choice));
    expect(files[0]?.content).toContain('export interface Root {\n  project: string;');
    expect(files[0]?.content).toContain('  author: Author;');
  });

  it('counts the alias of a root that is not an object', () => {
    const choice: TargetChoice = { target: 'typescript', options: defaultOptions('typescript') };
    expect(new TypeConverter().convert(request(choice, '[{"a": 1}]')).types).toBe(2);
    const java: TargetChoice = { target: 'java', options: defaultOptions('java') };
    expect(new TypeConverter().convert(request(java, '[{"a": 1}]')).files[0]?.name).toBe(
      'Root.java',
    );
  });

  it('follows the reading options and the main type name', () => {
    const converter = new TypeConverter();
    const choice: TargetChoice = { target: 'java', options: defaultOptions('java') };
    const { files } = converter.convert({
      ...request(choice),
      rootName: 'zap project',
      read: { ...READ_DEFAULTS, dates: false },
    });
    expect(files[0]?.name).toBe('ZapProject.java');
    expect(files[0]?.content).toContain('private String releasedOn;');
  });

  it('learns the types once while only the options of the language change', () => {
    const infer = vi.spyOn(TypeInferrer.prototype, 'infer');
    const converter = new TypeConverter();
    const java = defaultOptions('java');
    converter.convert(request({ target: 'java', options: java }));
    converter.convert(request({ target: 'java', options: { ...java, accessors: false } }));
    expect(infer).toHaveBeenCalledTimes(1);
    converter.convert(request({ target: 'java', options: { ...java, style: 'lombok' } }));
    expect(infer).toHaveBeenCalledTimes(2);
    converter.convert(request({ target: 'kotlin', options: defaultOptions('kotlin') }));
    expect(infer).toHaveBeenCalledTimes(3);
    infer.mockRestore();
  });

  it('refuses an empty or invalid text', () => {
    const choice: TargetChoice = { target: 'go', options: defaultOptions('go') };
    const converter = new TypeConverter();
    expect(failure(() => converter.convert(request(choice, '  '))).code).toBe('empty');
    const invalid = failure(() => converter.convert(request(choice, '{"a": }')));
    expect(invalid.code).toBe('invalid-json');
    expect(invalid.details.issue?.line).toBe(1);
  });

  it('refuses a text over 2 MB or nested deeper than 64', () => {
    const choice: TargetChoice = { target: 'go', options: defaultOptions('go') };
    const converter = new TypeConverter();
    const large = `"${'a'.repeat(CODEGEN_LIMITS.maxBytes)}"`;
    expect(failure(() => converter.convert(request(choice, large))).details.bytes).toBe(
      CODEGEN_LIMITS.maxBytes + 2,
    );
    const wide = `"${'\u00e9'.repeat(CODEGEN_LIMITS.maxBytes / 2)}"`;
    expect(failure(() => converter.convert(request(choice, wide))).code).toBe('too-large');
    const deep = `${'['.repeat(65)}${']'.repeat(65)}`;
    expect(failure(() => converter.convert(request(choice, deep))).code).toBe('too-deep');
    expect(converter.convert(request(choice, `${'['.repeat(64)}${']'.repeat(64)}`)).types).toBe(1);
  });

  it('refuses more than 500 classes or 2 000 fields', () => {
    const choice: TargetChoice = { target: 'go', options: defaultOptions('go') };
    const converter = new TypeConverter();
    const classes = JSON.stringify(
      Object.fromEntries(
        Array.from({ length: 501 }, (_, i) => [`k${String(i)}`, { [`f${String(i)}`]: i }]),
      ),
    );
    const many = failure(() =>
      converter.convert({
        ...request(choice, classes),
        read: { ...READ_DEFAULTS, dictionaries: false },
      }),
    );
    expect(many.code).toBe('too-many-classes');
    expect(many.details.count).toBe(501);
    const fields = JSON.stringify(
      Object.fromEntries(Array.from({ length: 2001 }, (_, i) => [`f${String(i)}`, i])),
    );
    expect(failure(() => converter.convert(request(choice, fields))).code).toBe('too-many-fields');
  });

  it('refuses code over its output limit', () => {
    const choice: TargetChoice = { target: 'java', options: defaultOptions('java') };
    const small = new TypeConverter({ ...CODEGEN_LIMITS, maxOutputBytes: 200 });
    const error = failure(() => small.convert(request(choice)));
    expect(error.code).toBe('output-too-large');
    expect(error.details.bytes).toBeGreaterThan(200);
    expect(CODEGEN_LIMITS.maxOutputBytes).toBe(5 * 1024 * 1024);
  });

  it('keeps 1 999 long keys within the limits (review of lot 1)', () => {
    const json = JSON.stringify(
      Object.fromEntries(
        Array.from({ length: 1999 }, (_, i) => [`${'k'.repeat(900)}${String(i)}`, i]),
      ),
    );
    const choice: TargetChoice = {
      target: 'java',
      options: {
        ...defaultOptions('java'),
        builder: true,
        objectMethods: true,
        allArgsConstructor: true,
      },
    };
    const files = new TypeConverter().convert(request(choice, json)).files;
    const size = files.reduce((total, file) => total + file.content.length, 0);
    expect(size).toBeLessThan(CODEGEN_LIMITS.maxOutputBytes);
  });
});

const JAVA = `public record Order(long id, @JsonProperty("created_at") Instant createdAt,
    List<Node> nodes, Status status) {}
class Node { String label; List<Node> children; }
enum Status { NEW, DONE }
`;

function codeRequest(
  choice: TargetChoice,
  extra: Pick<ConvertRequest, 'fieldNames'> = {},
): ConvertRequest {
  return { ...request(choice, JAVA), source: 'java', ...extra };
}

describe('TypeConverter, from code (lot 2)', () => {
  it('offers every target but the source, and an example JSON only from code', () => {
    expect(targetsFor('json')).not.toContain('json-example');
    expect(targetsFor('java')).toEqual([
      'typescript',
      'kotlin',
      'csharp',
      'python',
      'go',
      'json-schema',
      'zod',
      'json-example',
    ]);
    expect(targetsFor('typescript')).not.toContain('typescript');
    expect(TARGET_LANGUAGES).toHaveLength(9);
    expect(usesFieldNames('zod')).toBe(true);
    expect(usesFieldNames('java')).toBe(false);
  });

  it('needs its reader loaded first, then reads Java into every target', async () => {
    const converter = new TypeConverter();
    const choice: TargetChoice = { target: 'typescript', options: defaultOptions('typescript') };
    expect(failure(() => converter.convert(codeRequest(choice))).code).toBe('reader-unavailable');
    await converter.prepare({ source: 'java' });
    await converter.prepare({ source: 'java' });
    await converter.prepare({});
    for (const target of targetsFor('java')) {
      const conversion = converter.convert(
        codeRequest({ target, options: defaultOptions(target) } as TargetChoice),
      );
      expect(conversion.files[0]?.content.length).toBeGreaterThan(0);
      expect(conversion.counts).toEqual({ class: 1, record: 1, interface: 0, type: 0, enum: 1 });
    }
  });

  it('says a type parameter lost only where the target has no generics (spec A10)', async () => {
    const converter = new TypeConverter();
    await converter.prepare({ source: 'java' });
    const text =
      'class Users { Page<User> page; }\nclass Page<T> { List<T> items; }\nclass User { String name; }';
    const lossesFor = (target: TargetLanguage): readonly ReadLoss[] =>
      converter.convert({
        ...request({ target, options: defaultOptions(target) } as TargetChoice, text),
        source: 'java',
      }).losses;
    for (const target of ['typescript', 'kotlin', 'csharp'] as const) {
      expect(lossesFor(target), target).toEqual([]);
    }
    for (const target of ['python', 'go', 'zod', 'json-schema'] as const) {
      expect(lossesFor(target), target).toEqual([{ kind: 'generic', name: 'T' }]);
    }
    // `T` of the outer class, used by an inner one: no generic of its own to keep it.
    const inner = 'class Box<T> { Item item; class Item { T value; } }';
    const kept = converter.convert({
      ...request({ target: 'typescript', options: defaultOptions('typescript') }, inner),
      source: 'java',
    });
    expect(kept.losses).toEqual([{ kind: 'generic', name: 'T' }]);
    expect(kept.files[0]?.content).toContain('value: unknown;');
  });

  it('keeps a declared union where the target has unions, and says it lost elsewhere', async () => {
    const converter = new TypeConverter();
    await converter.prepare({ source: 'typescript' });
    const text = `interface A { a: string | number; b: Cat | Dog; c?: string | null }
      interface Cat { x: string }
      interface Dog { y: number }`;
    const convert = (target: TargetLanguage) =>
      converter.convert({
        ...request({ target, options: defaultOptions(target) } as TargetChoice, text),
        source: 'typescript',
      });
    const python = convert('python');
    expect(python.files[0]?.content).toContain('a: str | float');
    expect(python.files[0]?.content).toContain('b: Cat | Dog');
    expect(python.losses).toEqual([]);
    expect(convert('zod').losses).toEqual([]);
    expect(convert('json-schema').losses).toEqual([]);
    for (const target of ['java', 'kotlin', 'csharp', 'go'] as const) {
      const conversion = convert(target);
      expect(conversion.losses, target).toEqual([
        { kind: 'union', name: 'string | number' },
        { kind: 'union', name: 'Cat | Dog' },
      ]);
      expect(conversion.files.map((file) => file.content).join('\n'), target).toContain(
        'Declared as one of several types: written as a loose type.',
      );
    }
  });

  it('names the types for the target: Node is the DOM’s in TypeScript', async () => {
    const converter = new TypeConverter();
    await converter.prepare({ source: 'java' });
    const choice: TargetChoice = { target: 'typescript', options: defaultOptions('typescript') };
    const conversion = converter.convert(codeRequest(choice));
    expect(conversion.typeNames).toEqual(['Order', 'Node2']);
    expect(conversion.files[0]?.content).toContain('  created_at: string;');
    expect(conversion.files[0]?.content).toContain('export interface Node2 {');
    const source = converter.convert(codeRequest(choice, { fieldNames: 'source' }));
    expect(source.files[0]?.content).toContain('  createdAt: string;');
  });

  it('keeps the JSON names in a language with annotations, whatever "Field names" says', async () => {
    const converter = new TypeConverter();
    await converter.prepare({ source: 'java' });
    const choice: TargetChoice = { target: 'kotlin', options: defaultOptions('kotlin') };
    const kotlin = converter.convert(codeRequest(choice, { fieldNames: 'source' }));
    expect(kotlin.files[0]?.content).toContain('@SerialName("created_at")');
  });

  it('writes the example JSON from the main type chosen', async () => {
    const converter = new TypeConverter();
    await converter.prepare({ source: 'java' });
    const choice: TargetChoice = {
      target: 'json-example',
      options: { ...defaultOptions('json-example'), mainType: 'Node' },
    };
    const [file] = converter.convert(codeRequest(choice)).files;
    expect(file?.name).toBe('Node.json');
    expect(file?.content.startsWith('{\n  "label": "text",')).toBe(true);
  });

  it('turns the errors of a reader into its own', async () => {
    const converter = new TypeConverter({ ...CODEGEN_LIMITS, maxClasses: 1 });
    await converter.prepare({ source: 'typescript' });
    const choice: TargetChoice = { target: 'java', options: defaultOptions('java') };
    const ts = (text: string) => ({ ...request(choice, text), source: 'typescript' as const });
    expect(failure(() => converter.convert(ts('interface A {} interface B {}'))).details).toEqual({
      count: 2,
    });
    expect(failure(() => converter.convert(ts('  '))).code).toBe('empty');
    expect(failure(() => converter.convert(ts('type A = 1;'))).code).toBe('no-declaration');
    const broken = failure(() => converter.convert(ts('interface {\n  a: string;\n')));
    expect(broken.code).toBe('invalid-source');
    expect(failure(() => converter.convert(ts('x'.repeat(3 * 1024 * 1024)))).code).toBe(
      'too-large',
    );
  });

  it('reads the code once while only the target changes', async () => {
    const converter = new TypeConverter();
    await converter.prepare({ source: 'java' });
    const read = vi.spyOn(converter as unknown as { readCode: () => unknown }, 'readCode');
    converter.convert(codeRequest({ target: 'go', options: defaultOptions('go') }));
    converter.convert(codeRequest({ target: 'zod', options: defaultOptions('zod') }));
    expect(read).toHaveBeenCalledTimes(1);
  });
});

describe('TypeConverter, names read from code', () => {
  /** The type names a target declares, by the way each language declares them. */
  const DECLARED: Record<string, RegExp> = {
    typescript: /(?:interface|type) (\S+?)(?:<| =| \{)/g,
    java: /(?:class|enum|record) (\S+?)[ <({]/g,
    kotlin: /(?:class) (\S+?)[ <(]/g,
    csharp: /(?:class|enum|record) (\S+?)[ <({\n]/g,
    python: /^class (\w\S*?)[(:]/gm,
    go: /^type (\S+) /gm,
    zod: /const (\S+?)Schema/g,
  };
  const BUILT_IN: Record<string, readonly string[]> = {
    go: ['string', 'int', 'int64', 'float64', 'bool', 'byte', 'rune', 'error', 'any', 'uintptr'],
    python: [
      'str',
      'int',
      'float',
      'bool',
      'list',
      'dict',
      'set',
      'tuple',
      'bytes',
      'object',
      'type',
    ],
  };

  it('gives every target identifiers it accepts, never one of its built-in types', async () => {
    const converter = new TypeConverter();
    await converter.prepare({ source: 'typescript' });
    const text = [
      'interface Foo$Bar { a: number; e: error; s: str; }',
      'interface error { b: number; }',
      'interface str { c: number; }',
      'interface any { d: number; }',
    ].join('\n');
    for (const target of targetsFor('typescript')) {
      const pattern = DECLARED[target];
      if (pattern === undefined) continue;
      const choice = { target, options: defaultOptions(target) } as TargetChoice;
      const code = converter
        .convert({ ...request(choice, text), source: 'typescript' })
        .files.map((file) => file.content)
        .join('\n');
      const names = [...code.matchAll(pattern)].map((match) => match[1] ?? '');
      expect(names.length, target).toBeGreaterThanOrEqual(4);
      for (const name of names) {
        expect(name, `${target}: ${name}`).toMatch(/^[A-Za-z_][A-Za-z0-9_]*$/);
        expect(BUILT_IN[target] ?? [], `${target}: ${name}`).not.toContain(name);
      }
    }
  });
});
