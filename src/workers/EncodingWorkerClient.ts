import { ENCODING_LIMITS } from '../engines/encoding/EncodingTypes';
import type {
  EncodingFailure,
  EncodingRequestBody,
  EncodingRequestType,
  EncodingResults,
  EncodingWorkerMessage,
} from './encodingProtocol';
import { RequestWorkerClient, type RequestWorkerPort } from './RequestWorkerClient';

export type EncodingWorkerPort = RequestWorkerPort<EncodingWorkerMessage>;

/** A request that did not give a result; the page turns its failure into a sentence. */
export class EncodingWorkerError extends Error {
  constructor(readonly failure: EncodingFailure) {
    super(`Encoding worker: ${failure.code}`);
  }
}

/** A computation stops after 5 s (spec § 4, E9). */
export const ENCODING_TIME_LIMITS: Readonly<Record<EncodingRequestType, number>> = {
  run: ENCODING_LIMITS.timeoutMs,
};

/**
 * Talks to the encoder's Web Worker: one computation at a time, the latest wins (the one
 * still waiting is dropped); past the time limit the worker is stopped and started again.
 */
export class EncodingWorkerClient extends RequestWorkerClient<
  EncodingRequestBody,
  EncodingResults,
  EncodingFailure
> {
  constructor(
    startWorker: () => EncodingWorkerPort,
    limits: Readonly<Record<EncodingRequestType, number>> = ENCODING_TIME_LIMITS,
  ) {
    super({
      startWorker,
      limits,
      failure: (failure) => failure,
      error: (failure) => new EncodingWorkerError(failure),
    });
  }

  /**
   * A client of the real worker, bundled by Vite as a separate file. The bytes of a file are
   * copied, not moved, to it: the page keeps them to compute again when an option changes.
   */
  static forBrowser(): EncodingWorkerClient {
    return new EncodingWorkerClient(
      () => new Worker(new URL('./encoding.worker.ts', import.meta.url), { type: 'module' }),
    );
  }
}
