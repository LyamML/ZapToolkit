import { describe, expect, it } from 'vitest';

import { sampleOf } from './testSample';
import { TypeInferrer } from './TypeInferrer';
import {
  TYPESCRIPT_DEFAULTS,
  TypeScriptEmitter,
  type TypeScriptOptions,
} from './TypeScriptEmitter';

function emit(json: string, options: Partial<TypeScriptOptions> = {}): string {
  const model = new TypeInferrer().infer(sampleOf(json), 'Root');
  return new TypeScriptEmitter().emit(model, { ...TYPESCRIPT_DEFAULTS, ...options });
}

describe('TypeScriptEmitter', () => {
  it('names its language', () => {
    expect(new TypeScriptEmitter().language).toBe('typescript');
  });

  it('writes exported interfaces by default, the root first', () => {
    expect(emit('{"name": "Zap", "author": {"site": "x"}, "tools": [{"id": 1}], "ok": true}'))
      .toBe(`export interface Root {
  name: string;
  author: Author;
  tools: Tool[];
  ok: boolean;
}

export interface Author {
  site: string;
}

export interface Tool {
  id: number;
}
`);
  });

  it('writes optional and nullable fields', () => {
    expect(emit('[{"id": 1, "note": null}, {"id": 2, "note": "x", "aliases": []}]'))
      .toBe(`export type Root = RootItem[];

export interface RootItem {
  id: number;
  note: string | null;
  aliases?: unknown[];
}
`);
  });

  it('writes type aliases, readonly fields, without export', () => {
    expect(emit('{"a": 1}', { declaration: 'type', readonly: true, exported: false }))
      .toBe(`type Root = {
  readonly a: number;
};
`);
  });

  it('quotes keys that are not identifiers', () => {
    expect(emit('{"first-name": "L", "1st": true, "say \\"hi\\"": null}')).toBe(
      `export interface Root {
  "first-name": string;
  "1st": boolean;
  "say \\"hi\\"": null;
}
`,
    );
  });

  it('wraps union items in parentheses', () => {
    expect(emit('[1, "a"]')).toBe('export type Root = (number | string)[];\n');
  });

  it('writes an empty object', () => {
    expect(emit('{}')).toBe('export interface Root {}\n');
    expect(emit('{}', { declaration: 'type' })).toBe('export type Root = {};\n');
  });

  it('writes a primitive root', () => {
    expect(emit('null')).toBe('export type Root = null;\n');
  });

  it('writes a dictionary as a Record', () => {
    expect(emit('{"scores": {"1": 2, "2": 3}}')).toBe(`export interface Root {
  scores: Record<string, number>;
}
`);
  });

  it('escapes invisible and bidi characters of a quoted key', () => {
    const code = emit('{"a\u202eb\u200b": 1, "x\\"y": 2}');
    expect(code).toContain('  "a\\u202eb\\u200b": number;');
    expect(code).toContain('  "x\\"y": number;');
    expect(code).toMatch(/^[\n\x20-\x7e]*$/);
  });

  it('gives one file named after the root', () => {
    const model = new TypeInferrer().infer(sampleOf('{"a": 1}'), 'Tool');
    const emitter = new TypeScriptEmitter();
    expect(emitter.emitFiles(model, emitter.defaults)).toEqual([
      { name: 'Tool.ts', content: 'export interface Tool {\n  a: number;\n}\n' },
    ]);
    expect(emitter.naming().reserved.has('Promise')).toBe(true);
  });

  it('keeps accented keys readable, and escapes hidden characters', () => {
    const code = emit('{"donn\u00e9es": 1, "a\\u202eb": 2}');
    expect(code).toContain('  "donn\u00e9es": number;');
    expect(code).toContain('  "a\\u202eb": number;');
  });
});
