import type {
  CharactersFailure,
  CharactersRequestBody,
  CharactersRequestType,
  CharactersResults,
  CharactersWorkerMessage,
} from './charactersProtocol';
import { RequestWorkerClient, type RequestWorkerPort } from './RequestWorkerClient';

export type CharactersWorkerPort = RequestWorkerPort<CharactersWorkerMessage>;

/** A request that did not give a result; the page turns its failure into a sentence. */
export class CharactersWorkerError extends Error {
  constructor(readonly failure: CharactersFailure) {
    super(`Characters worker: ${failure.code}`);
  }
}

/** A text of a few megabytes is read in a few seconds: past 30 s, something is stuck. */
export const CHARACTERS_TIME_LIMITS: Readonly<Record<CharactersRequestType, number>> = {
  inspect: 30_000,
  clean: 30_000,
};

/**
 * Talks to the character inspector's Web Worker: one request of each kind at a time, the
 * latest wins, and past its time limit the worker is stopped and started again.
 */
export class CharactersWorkerClient extends RequestWorkerClient<
  CharactersRequestBody,
  CharactersResults,
  CharactersFailure
> {
  constructor(
    startWorker: () => CharactersWorkerPort,
    limits: Readonly<Record<CharactersRequestType, number>> = CHARACTERS_TIME_LIMITS,
  ) {
    super({
      startWorker,
      limits,
      failure: (failure) => failure,
      error: (failure) => new CharactersWorkerError(failure),
    });
  }

  /** A client of the real worker, bundled by Vite as a separate file. */
  static forBrowser(): CharactersWorkerClient {
    return new CharactersWorkerClient(
      () => new Worker(new URL('./characters.worker.ts', import.meta.url), { type: 'module' }),
    );
  }
}
