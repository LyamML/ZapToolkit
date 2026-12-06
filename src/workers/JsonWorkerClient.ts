import { JSON_LIMITS } from '../engines/json/JsonLimits';
import type {
  JsonFailure,
  JsonRequestBody,
  JsonRequestType,
  JsonResults,
  JsonWorkerMessage,
} from './jsonProtocol';
import { RequestWorkerClient, type RequestWorkerPort } from './RequestWorkerClient';

/** The part of a `Worker` the client uses; a fake stands in for it in tests. */
export type JsonWorkerPort = RequestWorkerPort<JsonWorkerMessage>;

/** A request that did not give a result; the page turns its failure into a sentence. */
export class JsonWorkerError extends Error {
  constructor(readonly failure: JsonFailure) {
    super(`JSON worker: ${failure.code}`);
  }
}

/** Time limits per kind of request (D-053 § 4): analysis 10 s, query 2 s, validation 5 s. */
export const TIME_LIMITS: Readonly<Record<JsonRequestType, number>> = {
  analyze: JSON_LIMITS.parseTimeoutMs,
  transform: JSON_LIMITS.parseTimeoutMs,
  typescript: JSON_LIMITS.parseTimeoutMs,
  schema: JSON_LIMITS.parseTimeoutMs,
  tree: JSON_LIMITS.parseTimeoutMs,
  table: JSON_LIMITS.parseTimeoutMs,
  query: JSON_LIMITS.queryTimeoutMs,
  validate: JSON_LIMITS.validateTimeoutMs,
  sample: JSON_LIMITS.validateTimeoutMs,
};

/** Talks to the JSON Web Worker: one request of each kind at a time, each with its limit. */
export class JsonWorkerClient extends RequestWorkerClient<
  JsonRequestBody,
  JsonResults,
  JsonFailure
> {
  constructor(
    startWorker: () => JsonWorkerPort,
    limits: Readonly<Record<JsonRequestType, number>> = TIME_LIMITS,
  ) {
    super({
      startWorker,
      limits,
      failure: (failure) => failure,
      error: (failure) => new JsonWorkerError(failure),
    });
  }

  /** A client of the real worker, bundled by Vite as a separate file. */
  static forBrowser(): JsonWorkerClient {
    return new JsonWorkerClient(
      () => new Worker(new URL('./json.worker.ts', import.meta.url), { type: 'module' }),
    );
  }
}
