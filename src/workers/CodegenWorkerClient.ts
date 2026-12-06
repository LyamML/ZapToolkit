import { CODEGEN_LIMITS } from '../engines/codegen/TypeConverter';
import type {
  CodegenFailure,
  CodegenRequestBody,
  CodegenRequestType,
  CodegenResults,
  CodegenWorkerMessage,
} from './codegenProtocol';
import { RequestWorkerClient, type RequestWorkerPort } from './RequestWorkerClient';

export type CodegenWorkerPort = RequestWorkerPort<CodegenWorkerMessage>;

/** A conversion that did not give a result; the page turns its failure into a sentence. */
export class CodegenWorkerError extends Error {
  constructor(readonly failure: CodegenFailure) {
    super(`Type converter worker: ${failure.code}`);
  }
}

/** A conversion stops after 5 s (D-055 § 3). */
export const CODEGEN_TIME_LIMITS: Readonly<Record<CodegenRequestType, number>> = {
  convert: CODEGEN_LIMITS.timeoutMs,
};

/** Talks to the type converter's Web Worker: one conversion at a time, the latest wins. */
export class CodegenWorkerClient extends RequestWorkerClient<
  CodegenRequestBody,
  CodegenResults,
  CodegenFailure
> {
  constructor(
    startWorker: () => CodegenWorkerPort,
    limits: Readonly<Record<CodegenRequestType, number>> = CODEGEN_TIME_LIMITS,
  ) {
    super({
      startWorker,
      limits,
      failure: (failure) => failure,
      error: (failure) => new CodegenWorkerError(failure),
    });
  }

  /** A client of the real worker, bundled by Vite as a separate file. */
  static forBrowser(): CodegenWorkerClient {
    return new CodegenWorkerClient(
      () => new Worker(new URL('./codegen.worker.ts', import.meta.url), { type: 'module' }),
    );
  }
}
