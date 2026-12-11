import { CodegenError, TypeConverter } from '../engines/codegen/TypeConverter';
import type { CodegenFailure, CodegenRequest, CodegenResponse } from './codegenProtocol';

/**
 * Runs inside the type converter's Web Worker: a large or crafted JSON never freezes the
 * page, which stops the worker past its time limit. Only results and failure codes cross
 * back, never a stack trace.
 */
export class CodegenWorkerHost {
  constructor(private readonly converter = new TypeConverter()) {}

  /**
   * Loads the reader of the source first, if it is code: its grammar is a separate file.
   * `started` is called once it is loaded: the time limit is for the conversion only, not
   * for a slow network.
   */
  async handle(
    request: CodegenRequest,
    started: () => void = () => undefined,
  ): Promise<CodegenResponse> {
    try {
      await this.converter.prepare(request);
      started();
      const { files, types, losses, counts, typeNames } = this.converter.convert(request);
      const result =
        counts === undefined
          ? { files, types, losses, typeNames }
          : { files, types, losses, counts, typeNames };
      return { id: request.id, ok: true, result };
    } catch (error) {
      return { id: request.id, ok: false, failure: failureOf(error) };
    }
  }
}

function failureOf(error: unknown): CodegenFailure {
  if (!(error instanceof CodegenError)) {
    return { code: 'worker-failed' };
  }
  const { details } = error;
  switch (error.code) {
    case 'empty':
      return { code: 'empty' };
    case 'invalid-json':
      return details.issue === undefined
        ? { code: 'worker-failed' }
        : { code: 'invalid-json', issue: details.issue };
    case 'too-large':
      return { code: 'too-large', bytes: details.bytes ?? 0 };
    case 'too-deep':
      return { code: 'too-deep' };
    case 'too-many-classes':
      return { code: 'too-many-classes', count: details.count ?? 0 };
    case 'too-many-fields':
      return { code: 'too-many-fields', count: details.count ?? 0 };
    case 'output-too-large':
      return { code: 'output-too-large', bytes: details.bytes ?? 0 };
    case 'no-declaration':
      return { code: 'no-declaration' };
    case 'invalid-source':
      return { code: 'invalid-source', position: details.position ?? { line: 1, column: 1 } };
    case 'reader-unavailable':
      return { code: 'reader-unavailable' };
    case 'invalid-schema':
      return details.name === undefined
        ? { code: 'invalid-schema' }
        : { code: 'invalid-schema', name: details.name };
    case 'too-complex':
      return { code: 'too-complex' };
  }
}
