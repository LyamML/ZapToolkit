import ts from 'typescript';
import { describe, expect, it } from 'vitest';

import { EXAMPLE_DEFAULTS, ExampleEmitter } from './ExampleEmitter';
import { orderModel } from './testModels';
import type { TypeModel } from './TypeModel';
import { TYPESCRIPT_DEFAULTS, TypeScriptEmitter } from './TypeScriptEmitter';
import { ZOD_DEFAULTS, ZodEmitter } from './ZodEmitter';

/** This folder (the files stay in memory), so that `zod` resolves from the project's node_modules. */
const FOLDER = `${ts.sys.getCurrentDirectory()}/src/engines/codegen`;

/**
 * Type-checks generated files with `tsc --strict` (the compiler's API, nothing written to
 * disk): the code of a model with cycles must compile as it is pasted (review of lot 1:
 * TS7022 on `z.lazy`). Test only.
 */
function diagnostics(files: Readonly<Record<string, string>>): string[] {
  const options: ts.CompilerOptions = {
    strict: true,
    noEmit: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    skipLibCheck: true,
    types: [],
  };
  // The compiler writes paths with `/`, Windows included.
  const path = (name: string) => ts.sys.resolvePath(name).replace(/\\/g, '/');
  const virtual = new Map(
    Object.entries(files).map(([name, text]) => [path(`${FOLDER}/${name}`), text] as const),
  );
  const host = ts.createCompilerHost(options);
  const readFile = host.readFile.bind(host);
  const fileExists = host.fileExists.bind(host);
  const getSourceFile = host.getSourceFile.bind(host);
  host.readFile = (name) => virtual.get(path(name)) ?? readFile(name);
  host.fileExists = (name) => virtual.has(path(name)) || fileExists(name);
  host.getSourceFile = (name, language, ...rest) => {
    const text = virtual.get(path(name));
    return text === undefined
      ? getSourceFile(name, language, ...rest)
      : ts.createSourceFile(name, text, language);
  };
  const program = ts.createProgram([...virtual.keys()], options, host);
  return ts
    .getPreEmitDiagnostics(program)
    .map(
      (item) =>
        `TS${String(item.code)}: ${ts.flattenDiagnosticMessageText(item.messageText, '\n')}`,
    );
}

function code(model: TypeModel): Record<string, string> {
  const typescript = new TypeScriptEmitter().emit(model, TYPESCRIPT_DEFAULTS);
  const [zod] = new ZodEmitter().emitFiles(model, ZOD_DEFAULTS);
  const example = new ExampleEmitter().emitFiles(model, EXAMPLE_DEFAULTS)[0]?.content ?? '';
  return {
    'generated-types.ts': typescript,
    'generated-schemas.ts': zod?.content ?? '',
    // The example must fit both the interfaces and the schemas' inferred types.
    'generated-check.ts': [
      "import type { Order } from './generated-types';",
      "import { OrderSchema, type Order as Parsed } from './generated-schemas';",
      `const example: Order = ${example.trim()};`,
      'const parsed: Parsed = OrderSchema.parse(example);',
      'export { parsed };',
    ].join('\n'),
  };
}

describe('generated TypeScript and Zod', () => {
  it('compile under --strict for a model whose shapes hold each other', () => {
    expect(diagnostics(code(orderModel()))).toEqual([]);
  }, 30_000);

  it('would show a compile error (the check itself works)', () => {
    expect(diagnostics({ 'generated-bad.ts': 'const x: number = "a"; export { x };' })).toEqual([
      "TS2322: Type 'string' is not assignable to type 'number'.",
    ]);
  }, 30_000);
});
