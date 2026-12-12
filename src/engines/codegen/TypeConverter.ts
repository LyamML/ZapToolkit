import { analyzeJson, nestingDepth, utf8Length, type JsonIssue } from '../json/JsonParser';
import { ZapError } from '../shared/ZapError';
import type { CodeEmitter, GeneratedFile } from './CodeEmitter';
import { CSharpEmitter, type CSharpOptions } from './CSharpEmitter';
import { GoEmitter, type GoOptions } from './GoEmitter';
import { JavaEmitter, type JavaOptions } from './JavaEmitter';
import { ExampleEmitter, type ExampleOptions } from './ExampleEmitter';
import { JsonSchemaEmitter, type JsonSchemaOptions } from './JsonSchemaEmitter';
import { KotlinEmitter, type KotlinOptions } from './KotlinEmitter';
import { nameModel, type FieldNames } from './ModelNaming';
import { PythonEmitter, type PythonOptions } from './PythonEmitter';
import { TypeInferrer, TypeLimitError, type InferenceOptions } from './TypeInferrer';
import type { TypeModel, TypeRef } from './TypeModel';
import { TypeScriptEmitter, type TypeScriptOptions } from './TypeScriptEmitter';
import { ZodEmitter, type ZodOptions } from './ZodEmitter';
import { someType } from './TypeWalk';
import {
  SOURCE_READ_DEFAULTS,
  SourceReadError,
  type DeclarationCounts,
  type DeclarationReader,
  type ReadLoss,
  type SourcePosition,
  type SourceReadOptions,
} from './read/Declarations';
import type { SourceLanguage } from './read/SourceDetector';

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
  /** "Example JSON": data written from types read in code (spec 2.3). */
  readonly 'json-example': ExampleOptions;
}

export type TargetLanguage = keyof TargetOptions;

/** Every target, in the order of the "To" list: languages, then data. */
export const TARGET_LANGUAGES: readonly TargetLanguage[] = [
  'typescript',
  'java',
  'kotlin',
  'csharp',
  'python',
  'go',
  'json-schema',
  'zod',
  'json-example',
];

/**
 * The sources that need a reader of their own, loaded when needed: Java and TypeScript
 * (Lezer), JSON Schema.
 */
export type CodeLanguage = Exclude<SourceLanguage, 'json'>;

/**
 * The targets of a source: never the source itself (spec A14), and an example JSON only
 * from code (from a JSON, it would be the JSON again).
 */
export function targetsFor(source: SourceLanguage): readonly TargetLanguage[] {
  return TARGET_LANGUAGES.filter((target) =>
    source === 'json' ? target !== 'json-example' : target !== source,
  );
}

/** The targets that write the keys as such: "Field names" applies to them (spec A8). */
const KEY_TARGETS: ReadonlySet<TargetLanguage> = new Set([
  'typescript',
  'zod',
  'json-schema',
  'json-example',
]);

export function usesFieldNames(target: TargetLanguage): boolean {
  return KEY_TARGETS.has(target);
}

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
  'json-example': new ExampleEmitter(),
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
  /** "Main type name"; made a valid name of the language. A source in code names its own. */
  readonly rootName: string;
  /** "Reading the JSON". */
  readonly read: ReadOptions;
  /** The language of the text; JSON when missing. */
  readonly source?: SourceLanguage;
  /** "Reading the Java", for a source in code. */
  readonly sourceRead?: SourceReadOptions;
  /** "Field names", for a source in code and a target that writes keys (spec A8). */
  readonly fieldNames?: FieldNames;
};

export interface Conversion {
  readonly files: readonly GeneratedFile[];
  /** Types written: classes, interfaces, structs, and the alias of a root that is no object. */
  readonly types: number;
  /** What a source in code loses on the way (spec 2.2, point 4); empty from a JSON. */
  readonly losses: readonly ReadLoss[];
  /** The declarations read, for the status line; missing from a JSON. */
  readonly counts?: DeclarationCounts;
  /** The names of the types, main type first: the "Main type" list of the example JSON. */
  readonly typeNames: readonly string[];
}

export type CodegenErrorCode =
  | 'empty'
  | 'invalid-json'
  | 'too-large'
  | 'too-deep'
  | 'too-many-classes'
  | 'too-many-fields'
  | 'output-too-large'
  /** The code read has no class, interface or record (E8). */
  | 'no-declaration'
  /** A declaration that could not be read, and nothing else to convert. */
  | 'invalid-source'
  /** The grammar of the language could not be loaded (E9). */
  | 'reader-unavailable'
  /** A JSON Schema that is not one: no object, a `type` no schema has. */
  | 'invalid-schema'
  /** References of a JSON Schema that unfold into types too large to write. */
  | 'too-complex';

export interface CodegenErrorDetails {
  readonly bytes?: number;
  readonly issue?: JsonIssue;
  readonly count?: number;
  readonly position?: SourcePosition;
  /** The `type` of a JSON Schema that no schema has. */
  readonly name?: string;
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

/** The targets that write a declared union as such (`string | number`). */
const UNION_TARGETS: ReadonlySet<TargetLanguage> = new Set([
  'typescript',
  'python',
  'zod',
  'json-schema',
  'json-example',
]);

/** Unions said in the losses, at most: the page shows three. */
const MAX_UNION_LOSSES = 100;

/** The unions the code declares, each once, for a target that writes a loose type instead. */
function declaredUnions(model: TypeModel): ReadLoss[] {
  const names = new Set<string>();
  for (const shape of model.shapes) {
    for (const field of shape.fields) {
      someType(field.type, (inner) => {
        if (inner.kind === 'union' && inner.declared === true) {
          const members = inner.members.filter((member) => member.kind !== 'null');
          if (members.length > 1 && names.size < MAX_UNION_LOSSES) names.add(unionText(members));
        }
        return false;
      });
    }
  }
  return [...names].map((name) => ({ kind: 'union', name }));
}

/** `string | Cat[]`: a union as the loss line names it, cut at 40 characters. */
function unionText(members: readonly TypeRef[]): string {
  const text = members.map(memberText).join(' | ');
  return text.length > 40 ? `${text.slice(0, 39)}…` : text;
}

function memberText(type: TypeRef): string {
  switch (type.kind) {
    case 'integer':
    case 'number':
      return 'number';
    case 'object':
      return type.shape.name;
    case 'enum':
      return type.enumeration.name;
    case 'array':
      return `${memberText(type.item)}[]`;
    case 'map':
      return `Record<string, ${memberText(type.value)}>`;
    case 'union':
      return `(${type.members.map(memberText).join(' | ')})`;
    default:
      return type.kind;
  }
}

/** The targets that write a generic as such (`Page<T>`, spec A10). */
const GENERIC_TARGETS: ReadonlySet<TargetLanguage> = new Set([
  'typescript',
  'java',
  'kotlin',
  'csharp',
]);

/**
 * The losses of a target with generics: a type parameter is lost only where no generic of
 * its own holds it (`T` of an outer class used by an inner one).
 */
function keptParameters(read: ReadModel): readonly ReadLoss[] {
  const unbound = new Set<string>();
  const visit = (type: TypeRef): void => {
    someType(type, (inner) => {
      if (
        inner.kind === 'unknown' &&
        inner.reason?.kind === 'parameter' &&
        inner.reason.bound !== true
      ) {
        unbound.add(inner.reason.name);
      }
      return false;
    });
  };
  for (const shape of read.model.shapes) for (const field of shape.fields) visit(field.type);
  return read.losses.filter((loss) => loss.kind !== 'generic' || unbound.has(loss.name));
}

/** A model with what reading the code said about it. */
interface ReadModel {
  readonly model: TypeModel;
  readonly losses: readonly ReadLoss[];
  readonly counts?: DeclarationCounts;
}

/** The last model built: changing an option of the language only writes the code again. */
interface CachedModel extends ReadModel {
  readonly key: string;
}

/** Loads the reader of a language: its grammar is a separate file, fetched once. */
export type ReaderLoaders = Readonly<Record<CodeLanguage, () => Promise<DeclarationReader>>>;

const READER_LOADERS: ReaderLoaders = {
  java: async () => {
    const { JavaDeclarationReader } = await import('./read/JavaDeclarationReader');
    return new JavaDeclarationReader();
  },
  typescript: async () => {
    const { TypeScriptDeclarationReader } = await import('./read/TypeScriptDeclarationReader');
    return new TypeScriptDeclarationReader();
  },
  'json-schema': async () => {
    const { JsonSchemaReader } = await import('./read/JsonSchemaReader');
    return new JsonSchemaReader();
  },
};

/**
 * Converts a JSON text, declarations in Java or TypeScript, or a JSON Schema, into the types
 * of a language:
 * reads it within the limits, learns its types once (TypeInferrer for a JSON, shared with
 * the JSON workshop; a reader of code otherwise), then lets the language's emitter write
 * the files. Nothing of the text is ever run or sent anywhere.
 */
/**
 * How the code is read; a JSON Schema also gets the main type name of the page, for a root
 * without `title` (D-055 § 3: the name of the main type stays the user's).
 */
function sourceReadOf(source: CodeLanguage, request: ConvertRequest): SourceReadOptions {
  const options = request.sourceRead ?? SOURCE_READ_DEFAULTS;
  return source === 'json-schema' ? { ...options, rootName: request.rootName } : options;
}

export class TypeConverter {
  private cached: CachedModel | undefined;
  private readonly readers = new Map<CodeLanguage, DeclarationReader>();

  constructor(
    private readonly limits: CodegenLimits = CODEGEN_LIMITS,
    private readonly loaders: ReaderLoaders = READER_LOADERS,
  ) {}

  /** Loads the reader the request needs, once; a JSON needs none. */
  async prepare(request: Pick<ConvertRequest, 'source'>): Promise<void> {
    const source = request.source ?? 'json';
    if (source === 'json' || this.readers.has(source)) return;
    try {
      this.readers.set(source, await this.loaders[source]());
    } catch {
      throw new CodegenError('reader-unavailable');
    }
  }

  /** Converts; a source in code needs its reader loaded first ({@link prepare}). */
  convert(request: ConvertRequest): Conversion {
    const read = this.modelFor(request);
    const naming = namingOf(request);
    const model =
      (request.source ?? 'json') === 'json'
        ? read.model
        : nameModel(read.model, naming.reserved, {
            fileSafeNames: naming.inference.fileSafeNames ?? false,
            fieldNames: usesFieldNames(request.target) ? (request.fieldNames ?? 'json') : 'json',
          });
    const files = emitWith(request, model);
    const bytes = files.reduce((total, file) => total + utf8Length(file.content), 0);
    if (bytes > this.limits.maxOutputBytes) throw new CodegenError('output-too-large', { bytes });
    return {
      files,
      types: model.shapes.length + (model.root.kind === 'object' ? 0 : 1),
      losses: [
        ...(GENERIC_TARGETS.has(request.target) ? keptParameters(read) : read.losses),
        ...(UNION_TARGETS.has(request.target) ? [] : declaredUnions(model)),
      ],
      ...(read.counts === undefined ? {} : { counts: read.counts }),
      typeNames: model.shapes.map((shape) => shape.name),
    };
  }

  private modelFor(request: ConvertRequest): ReadModel {
    const source = request.source ?? 'json';
    const naming = namingOf(request);
    // A model read from code does not depend on the target: it is named afterwards.
    const key = JSON.stringify(
      source === 'json'
        ? [
            source,
            request.text,
            request.rootName,
            request.read,
            [...naming.reserved].sort(),
            naming.inference,
          ]
        : [source, request.text, sourceReadOf(source, request)],
    );
    if (this.cached?.key === key) return this.cached;
    const read = source === 'json' ? this.inferJson(request) : this.readCode(source, request);
    this.cached = { key, ...read };
    return read;
  }

  private inferJson(request: ConvertRequest): ReadModel {
    const naming = namingOf(request);
    const sample = readSample(request.text, this.limits);
    const inferrer = new TypeInferrer(naming.reserved, {
      ...request.read,
      ...naming.inference,
      maxShapes: this.limits.maxClasses,
      maxFields: this.limits.maxFields,
    });
    try {
      return { model: inferrer.infer(sample, request.rootName), losses: [] };
    } catch (error) {
      if (error instanceof TypeLimitError) {
        throw new CodegenError(error.code, { count: error.count });
      }
      throw error;
    }
  }

  private readCode(source: CodeLanguage, request: ConvertRequest): ReadModel {
    const reader = this.readers.get(source);
    if (reader === undefined) throw new CodegenError('reader-unavailable');
    checkSize(request.text, this.limits);
    if (request.text.trim() === '') throw new CodegenError('empty');
    try {
      return reader.read(request.text, sourceReadOf(source, request), this.limits);
    } catch (error) {
      if (error instanceof SourceReadError) {
        const { count, position, issue, name } = error.details;
        throw new CodegenError(error.code, {
          ...(count === undefined ? {} : { count }),
          ...(position === undefined ? {} : { position }),
          ...(issue === undefined ? {} : { issue }),
          ...(name === undefined ? {} : { name }),
        });
      }
      throw error;
    }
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
    case 'json-example':
      return EMITTERS['json-example'].naming(request.options);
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
    case 'json-example':
      return EMITTERS['json-example'].emitFiles(model, request.options);
  }
}

/** The size is checked before any parser reads the text (spec E3). */
function checkSize(text: string, limits: CodegenLimits): void {
  if (text.length > limits.maxBytes) {
    throw new CodegenError('too-large', { bytes: utf8Length(text) });
  }
  const bytes = utf8Length(text);
  if (bytes > limits.maxBytes) throw new CodegenError('too-large', { bytes });
}

/** Size and depth are checked before the parser builds anything (spec E3, E4). */
function readSample(text: string, limits: CodegenLimits) {
  checkSize(text, limits);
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
