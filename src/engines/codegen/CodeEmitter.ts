import type { InferenceOptions } from './TypeInferrer';
import type { TypeModel } from './TypeModel';

/** One file of generated code: its name (with folders, `/`) and its text. */
export interface GeneratedFile {
  readonly name: string;
  readonly content: string;
}

/** What the inference must know about a language before it names the shapes. */
export interface EmitterNaming {
  /** Names a type must not take: keywords, types the generated code imports. */
  readonly reserved: ReadonlySet<string>;
  readonly inference: Partial<Pick<InferenceOptions, 'rootItemTakesRootName' | 'fileSafeNames'>>;
}

/**
 * Writes a type model as code in one language (Strategy): the JSON workshop has TypeScript
 * and JSON Schema; the type converter adds Java, Kotlin, C#, Python, Go and Zod without
 * touching the inference.
 */
export interface CodeEmitter<Options> {
  /** Short name of the target, for the logs and the tests. */
  readonly language: string;
  /** The options of a first visit (D-052 § 2, D-055 § 3, spec 2.7). */
  readonly defaults: Options;
  naming(options: Options): EmitterNaming;
  /** One file, or one per class when the options ask for separate files (Java, C#). */
  emitFiles(model: TypeModel, options: Options): readonly GeneratedFile[];
}
