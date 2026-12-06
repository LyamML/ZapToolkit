import { describe, expect, it, vi } from 'vitest';

import { TypeInferrer } from './TypeInferrer';
import {
  CODEGEN_LIMITS,
  CodegenError,
  defaultOptions,
  READ_DEFAULTS,
  TARGET_LANGUAGES,
  TypeConverter,
  type ConvertRequest,
  type TargetChoice,
} from './TypeConverter';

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
    const names = TARGET_LANGUAGES.map((target) => {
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
