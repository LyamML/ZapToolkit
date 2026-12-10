import { DATA_LIMITS } from '../engines/data/DataLimits';
import type {
  DataFailure,
  DataRequestBody,
  DataRequestType,
  DataResults,
  DataWorkerMessage,
} from './dataProtocol';
import { RequestWorkerClient, type RequestWorkerPort } from './RequestWorkerClient';

export type DataWorkerPort = RequestWorkerPort<DataWorkerMessage>;

/** A request that did not give a result; the page turns its failure into a sentence. */
export class DataWorkerError extends Error {
  constructor(readonly failure: DataFailure) {
    super(`Data formats worker: ${failure.code}`);
  }
}

/** A conversion or a decoding stops after 10 s (D-065 § 5, E10). */
export const DATA_TIME_LIMITS: Readonly<Record<DataRequestType, number>> = {
  convert: DATA_LIMITS.timeoutMs,
  decode: DATA_LIMITS.timeoutMs,
};

/**
 * Talks to the data formats tool's Web Worker: one request of each kind at a time, the
 * latest wins; past the time limit the worker is stopped and started again.
 */
export class DataWorkerClient extends RequestWorkerClient<
  DataRequestBody,
  DataResults,
  DataFailure
> {
  constructor(
    startWorker: () => DataWorkerPort,
    limits: Readonly<Record<DataRequestType, number>> = DATA_TIME_LIMITS,
  ) {
    super({
      startWorker,
      limits,
      failure: (failure) => failure,
      error: (failure) => new DataWorkerError(failure),
    });
  }

  /** A client of the real worker, bundled by Vite as a separate file. */
  static forBrowser(): DataWorkerClient {
    return new DataWorkerClient(
      () => new Worker(new URL('./data.worker.ts', import.meta.url), { type: 'module' }),
    );
  }
}
