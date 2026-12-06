import { analyzeJson, nestingDepth, utf8Length, type JsonIssue } from '../json/JsonParser';
import { ZapError } from '../shared/ZapError';
import type { CodeEmitter, GeneratedFile } from './CodeEmitter';
import { CSharpEmitter, type CSharpOptions } from './CSharpEmitter';
import { GoEmitter, type GoOptions } from './GoEmitter';
import { JavaEmitter, type JavaOptions } from './JavaEmitter';
import { JsonSchemaEmitter, type JsonSchemaOptions } from './JsonSchemaEmitter';
import { KotlinEmitter, type KotlinOptions } from './KotlinEmitter';
import { PythonEmitter, type PythonOptions } from './PythonEmitter';
import { TypeInferrer, TypeLimitError, type InferenceOptions } from './TypeInferrer';
import type { TypeModel } from './TypeModel';
import { TypeScriptEmitter, type TypeScriptOptions } from './TypeScriptEmitter';
import { ZodEmitter, type ZodOptions } from './ZodEmitter';

const MB = 1024 * 1024;

/** Limits of the type converter (D-055 § 3). */
export const CODEGEN_LIMITS = {
  /** Text of the JSON, in UTF-8 bytes. */
  maxBytes: 2 * MB,
  /** Objects and arrays nested in each other. */
  maxDepth: 64,
  /** Types written (classes, interfaces, structs). */
  maxClasses: 500,
  /** Fields of all the types together. */
  maxFields: 2_000,
  /** The code written, all files together, in UTF-8 bytes. */
  maxOutputBytes: 5 * MB,
  /** One conversion, in the worker. */
  timeoutMs: 5_000,
} as const;

export type CodegenLimits = { readonly [K in keyof typeof CODEGEN_LIMITS]: number };

/** The options of each target language. */
export interface TargetOptions {
  readonly typescript: TypeScriptOptions;
  readonly java: JavaOptions;
  readonly kotlin: KotlinOptions;
  readonly csharp: CSharpOptions;
  readonly python: PythonOptions;
  readonly go: GoOptions;
  readonly 'json-schema': JsonSchemaOptions;
  readonly zod: ZodOptions;
}

export type TargetLanguage = keyof TargetOptions;

/** The targets of lot 1, in the order of the "To" list. */
export const TARGET_LANGUAGES: readonly TargetLanguage[] = [
  'typescript',
  'java',
  'kotlin',
  'csharp',
  'python',
  'go',
  'json-schema',
  'zod',
];

type Emitters = { readonly [L in TargetLanguage]: CodeEmitter<TargetOptions[L]> };

const EMITTERS: Emitters = {
  typescript: new TypeScriptEmitter(),
  java: new JavaEmitter(),
  kotlin: new KotlinEmitter(),
  csharp: new CSharpEmitter(),
  python: new PythonEmitter(),
  go: new GoEmitter(),
  'json-schema': new JsonSchemaEmitter(),
  zod: new ZodEmitter(),
};

/** The default options of a target. */
export function defaultOptions<L extends TargetLanguage>(target: L): TargetOptions[L] {
  return EMITTERS[target].defaults;
}

/** "Reading the JSON": the same for every language (mockup, spec 2.4). */
export type ReadOptions = Pick<InferenceOptions, 'dates' | 'dictionaries' | 'mergeSameShapes'>;

export const READ_DEFAULTS: ReadOptions = {
  dates: true,
  dictionaries: true,
  mergeSameShapes: true,
};

/** A target with its options; the type ties one to the other. */
export type TargetChoice = {
  readonly [L in TargetLanguage]: { readonly target: L; readonly options: TargetOptions[L] };
}[TargetLanguage];

export type ConvertRequest = TargetChoice & {
  readonly text: string;
  /** "Main type name"; made a valid name of the language. */
  readonly rootName: string;
  readonly read: ReadOptions;
};

export interface Conversion {
  readonly files: readonly GeneratedFile[];
  /** Types written: classes, interfaces, structs, and the alias of a root that is no object. */
  readonly types: number;
}

export type CodegenErrorCode =
  | 'empty'
  | 'invalid-json'
  | 'too-large'
  | 'too-deep'
  | 'too-many-classes'
  | 'too-many-fields'
  | 'output-too-large';

export interface CodegenErrorDetails {
  readonly bytes?: number;
  readonly issue?: JsonIssue;
  readonly count?: number;
}

/** Error raised by the converter; the page turns its `code` into a sentence. */
export class CodegenError extends ZapError {
  declare readonly code: CodegenErrorCode;

  constructor(
    code: CodegenErrorCode,
    readonly details: CodegenErrorDetails = {},
  ) {
    super(`Type converter: ${code}`, code);
  }
}

/** The last model built: changing an option of the language only writes the code again. */
interface CachedModel {
  readonly key: string;
  readonly model: TypeModel;
}

/**
 * Converts a JSON text into the types of a language: reads it within the limits, learns its
 * types once (TypeInferrer, shared with the JSON workshop), then lets the language's emitter
 * write the files. Nothing of the text is ever run or sent anywhere.
 */
export class TypeConverter {
  private cached: CachedModel | undefined;

  constructor(private readonly limits: CodegenLimits = CODEGEN_LIMITS) {}

  convert(request: ConvertRequest): Conversion {
    const model = this.modelFor(request);
    const files = emitWith(request, model);
    const bytes = files.reduce((total, file) => total + utf8Length(file.content), 0);
    if (bytes > this.limits.maxOutputBytes) throw new CodegenError('output-too-large', { bytes });
    return { files, types: model.shapes.length + (model.root.kind === 'object' ? 0 : 1) };
  }

  private modelFor(request: ConvertRequest): TypeModel {
    const naming = namingOf(request);
    const key = JSON.stringify([
      request.text,
      request.rootName,
      request.read,
      [...naming.reserved].sort(),
      naming.inference,
    ]);
    if (this.cached?.key === key) return this.cached.model;
    const sample = readSample(request.text, this.limits);
    const inferrer = new TypeInferrer(naming.reserved, {
      ...request.read,
      ...naming.inference,
      maxShapes: this.limits.maxClasses,
      maxFields: this.limits.maxFields,
    });
    let model: TypeModel;
    try {
      model = inferrer.infer(sample, request.rootName);
    } catch (error) {
      if (error instanceof TypeLimitError) {
        throw new CodegenError(error.code, { count: error.count });
      }
      throw error;
    }
    this.cached = { key, model };
    return model;
  }
}

function namingOf(request: ConvertRequest) {
  switch (request.target) {
    case 'typescript':
      return EMITTERS.typescript.naming(request.options);
    case 'java':
      return EMITTERS.java.naming(request.options);
    case 'kotlin':
      return EMITTERS.kotlin.naming(request.options);
    case 'csharp':
      return EMITTERS.csharp.naming(request.options);
    case 'python':
      return EMITTERS.python.naming(request.options);
    case 'go':
      return EMITTERS.go.naming(request.options);
    case 'json-schema':
      return EMITTERS['json-schema'].naming(request.options);
    case 'zod':
      return EMITTERS.zod.naming(request.options);
  }
}

function emitWith(request: ConvertRequest, model: TypeModel): readonly GeneratedFile[] {
  switch (request.target) {
    case 'typescript':
      return EMITTERS.typescript.emitFiles(model, request.options);
    case 'java':
      return EMITTERS.java.emitFiles(model, request.options);
    case 'kotlin':
      return EMITTERS.kotlin.emitFiles(model, request.options);
    case 'csharp':
      return EMITTERS.csharp.emitFiles(model, request.options);
    case 'python':
      return EMITTERS.python.emitFiles(model, request.options);
    case 'go':
      return EMITTERS.go.emitFiles(model, request.options);
    case 'json-schema':
      return EMITTERS['json-schema'].emitFiles(model, request.options);
    case 'zod':
      return EMITTERS.zod.emitFiles(model, request.options);
  }
}

/** Size and depth are checked before the parser builds anything (spec E3, E4). */
function readSample(text: string, limits: CodegenLimits) {
  if (text.length > limits.maxBytes) {
    throw new CodegenError('too-large', { bytes: utf8Length(text) });
  }
  const bytes = utf8Length(text);
  if (bytes > limits.maxBytes) throw new CodegenError('too-large', { bytes });
  if (nestingDepth(text) > limits.maxDepth) throw new CodegenError('too-deep');
  const analysis = analyzeJson(text);
  switch (analysis.status) {
    case 'empty':
      throw new CodegenError('empty');
    case 'invalid':
      throw new CodegenError('invalid-json', { issue: analysis.issue });
    case 'valid':
      return analysis.root;
  }
}
