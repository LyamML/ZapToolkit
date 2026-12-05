import type { TypeModel } from './TypeModel';

/**
 * Writes a type model as code in one language (Strategy): the workshop has TypeScript and
 * JSON Schema; the future type converter adds languages without touching the inference.
 */
export interface CodeEmitter<Options> {
  /** Short name of the target, for the file extension and the logs. */
  readonly language: string;
  emit(model: TypeModel, options: Options): string;
}
