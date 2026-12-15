import { RequestWorkerClient, type RequestWorkerPort } from './RequestWorkerClient';
import type {
  TextCleanFailure,
  TextCleanRequestBody,
  TextCleanRequestType,
  TextCleanResults,
  TextCleanWorkerMessage,
} from './textCleanProtocol';

export type TextCleanWorkerPort = RequestWorkerPort<TextCleanWorkerMessage>;

/** A request that did not give a result; the page turns its failure into a sentence. */
export class TextCleanWorkerError extends Error {
  constructor(readonly failure: TextCleanFailure) {
    super(`Text cleaner worker: ${failure.code}`);
  }
}

/** A text of a few megabytes is cleaned in a few seconds: past 30 s, something is stuck. */
export const TEXT_CLEAN_TIME_LIMITS: Readonly<Record<TextCleanRequestType, number>> = {
  clean: 30_000,
};

/** Talks to the text cleaner's Web Worker: the latest request wins; past its limit, a restart. */
export class TextCleanWorkerClient extends RequestWorkerClient<
  TextCleanRequestBody,
  TextCleanResults,
  TextCleanFailure
> {
  constructor(
    startWorker: () => TextCleanWorkerPort,
    limits: Readonly<Record<TextCleanRequestType, number>> = TEXT_CLEAN_TIME_LIMITS,
  ) {
    super({
      startWorker,
      limits,
      failure: (failure) => failure,
      error: (failure) => new TextCleanWorkerError(failure),
    });
  }

  /** A client of the real worker, bundled by Vite as a separate file. */
  static forBrowser(): TextCleanWorkerClient {
    return new TextCleanWorkerClient(
      () => new Worker(new URL('./textClean.worker.ts', import.meta.url), { type: 'module' }),
    );
  }
}
