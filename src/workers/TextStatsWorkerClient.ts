import type {
  TextStatsFailure,
  TextStatsRequestBody,
  TextStatsRequestType,
  TextStatsResults,
  TextStatsWorkerMessage,
} from './textStatsProtocol';
import { RequestWorkerClient, type RequestWorkerPort } from './RequestWorkerClient';

export type TextStatsWorkerPort = RequestWorkerPort<TextStatsWorkerMessage>;

/** A request that did not give a result; the page turns its failure into a sentence. */
export class TextStatsWorkerError extends Error {
  constructor(readonly failure: TextStatsFailure) {
    super(`Text analysis worker: ${failure.code}`);
  }
}

/** A text of a few megabytes is read in a few seconds: past 30 s, something is stuck. */
export const TEXT_STATS_TIME_LIMITS: Readonly<Record<TextStatsRequestType, number>> = {
  analyse: 30_000,
};

/** Talks to the text analysis Web Worker: the latest request wins; past its limit, a restart. */
export class TextStatsWorkerClient extends RequestWorkerClient<
  TextStatsRequestBody,
  TextStatsResults,
  TextStatsFailure
> {
  constructor(
    startWorker: () => TextStatsWorkerPort,
    limits: Readonly<Record<TextStatsRequestType, number>> = TEXT_STATS_TIME_LIMITS,
  ) {
    super({
      startWorker,
      limits,
      failure: (failure) => failure,
      error: (failure) => new TextStatsWorkerError(failure),
    });
  }

  /** A client of the real worker, bundled by Vite as a separate file. */
  static forBrowser(): TextStatsWorkerClient {
    return new TextStatsWorkerClient(
      () => new Worker(new URL('./textStats.worker.ts', import.meta.url), { type: 'module' }),
    );
  }
}
