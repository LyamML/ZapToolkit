import type {
  DiffFailure,
  DiffRequestBody,
  DiffRequestType,
  DiffResults,
  DiffWorkerMessage,
} from './diffProtocol';
import { RequestWorkerClient, type RequestWorkerPort } from './RequestWorkerClient';

export type DiffWorkerPort = RequestWorkerPort<DiffWorkerMessage>;

/** A request that did not give a result; the page turns its failure into a sentence. */
export class DiffWorkerError extends Error {
  constructor(readonly failure: DiffFailure) {
    super(`Diff worker: ${failure.code}`);
  }
}

/**
 * A comparison stops after 10 s. Two texts of 10 000 lines take a few tenths of a second;
 * only texts far larger, or of millions of short lines, come near it.
 */
export const DIFF_TIME_LIMITS: Readonly<Record<DiffRequestType, number>> = {
  compare: 10_000,
};

/**
 * Talks to the diff checker's Web Worker: one comparison at a time, the latest wins (the
 * one still waiting is dropped); past the time limit the worker is stopped and started again.
 */
export class DiffWorkerClient extends RequestWorkerClient<
  DiffRequestBody,
  DiffResults,
  DiffFailure
> {
  constructor(
    startWorker: () => DiffWorkerPort,
    limits: Readonly<Record<DiffRequestType, number>> = DIFF_TIME_LIMITS,
  ) {
    super({
      startWorker,
      limits,
      failure: (failure) => failure,
      error: (failure) => new DiffWorkerError(failure),
    });
  }

  /** A client of the real worker, bundled by Vite as a separate file. */
  static forBrowser(): DiffWorkerClient {
    return new DiffWorkerClient(
      () => new Worker(new URL('./diff.worker.ts', import.meta.url), { type: 'module' }),
    );
  }
}
