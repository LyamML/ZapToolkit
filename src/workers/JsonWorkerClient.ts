import { JSON_LIMITS } from '../engines/json/JsonLimits';
import type {
  JsonFailure,
  JsonRequestBody,
  JsonRequestType,
  JsonResponse,
  JsonResults,
  JsonWorkerMessage,
} from './jsonProtocol';

/** The part of a `Worker` the client uses; a fake stands in for it in tests. */
export interface JsonWorkerPort {
  postMessage(message: unknown): void;
  addEventListener(
    type: 'message',
    listener: (event: MessageEvent<JsonWorkerMessage>) => void,
  ): void;
  addEventListener(type: 'error', listener: () => void): void;
  terminate(): void;
}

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

interface Pending {
  readonly body: JsonRequestBody;
  /** Settles the caller's promise; empty once a newer request has replaced it. */
  settle: ((response: JsonResponse) => void) | undefined;
  /** Set once the worker has started the request. */
  timer: ReturnType<typeof setTimeout> | undefined;
  /** Sent to the worker; a request waits while one of its kind is there. */
  posted: boolean;
}

/**
 * Talks to the JSON Web Worker. One request of each kind in the worker at a time: a new
 * analysis replaces the one still waiting (it fails with `superseded`) and is sent only when
 * the worker is done with the previous one, so typing never piles work up. Each request has a time limit counted from the moment the worker starts it; past it,
 * the request fails with `timeout`, the worker is stopped (the only way to end a parse or a
 * `pattern` stuck on a crafted input) and the other requests go on in a fresh one.
 */
export class JsonWorkerClient {
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();
  private port: JsonWorkerPort | undefined;

  constructor(
    private readonly startWorker: () => JsonWorkerPort,
    private readonly limits: Readonly<Record<JsonRequestType, number>> = TIME_LIMITS,
  ) {}

  /** A client of the real worker, bundled by Vite as a separate file. */
  static forBrowser(): JsonWorkerClient {
    return new JsonWorkerClient(
      () => new Worker(new URL('./json.worker.ts', import.meta.url), { type: 'module' }),
    );
  }

  /**
   * Sends a request; a request of the same kind still waiting is replaced.
   * @throws JsonWorkerError with the failure.
   */
  request<T extends JsonRequestType>(
    body: JsonRequestBody & { readonly type: T },
  ): Promise<JsonResults[T]> {
    for (const [waitingId, pending] of [...this.pending]) {
      if (pending.body.type === body.type && pending.settle !== undefined) {
        const settle = pending.settle;
        pending.settle = undefined;
        if (!pending.posted) {
          this.pending.delete(waitingId);
        }
        settle({ id: 0, ok: false, failure: { code: 'superseded' } });
      }
    }
    const id = this.nextId;
    this.nextId += 1;
    return new Promise<JsonResults[T]>((resolve, reject) => {
      this.pending.set(id, {
        body,
        timer: undefined,
        posted: false,
        settle: (response) => {
          if (response.ok) {
            resolve(response.result as JsonResults[T]);
          } else {
            reject(new JsonWorkerError(response.failure));
          }
        },
      });
      if (!this.busyWith(body.type)) {
        this.post(id);
      }
    });
  }

  /** Whether the worker is still on a request of this kind. */
  private busyWith(type: JsonRequestType): boolean {
    return [...this.pending.values()].some(
      (pending) => pending.posted && pending.body.type === type,
    );
  }

  /** Stops the worker; waiting requests fail. Called when the page closes. */
  dispose(): void {
    this.failAll({ code: 'worker-failed' });
  }

  private post(id: number): void {
    const pending = this.pending.get(id);
    if (pending !== undefined) {
      pending.posted = true;
      this.connect().postMessage({ ...pending.body, id });
    }
  }

  private connect(): JsonWorkerPort {
    if (this.port === undefined) {
      const port = this.startWorker();
      port.addEventListener('message', (event) => {
        if (port === this.port) {
          this.receive(event.data);
        }
      });
      // The worker could not start or crashed: nothing more will come from it.
      port.addEventListener('error', () => {
        if (port === this.port) {
          this.failAll({ code: 'worker-failed' });
        }
      });
      this.port = port;
    }
    return this.port;
  }

  /** Ends the current worker; the requests still wanted start again in a fresh one. */
  private restart(): void {
    this.port?.terminate();
    this.port = undefined;
    for (const [id, pending] of [...this.pending]) {
      clearTimeout(pending.timer);
      pending.timer = undefined;
      if (pending.settle === undefined) {
        this.pending.delete(id);
      } else {
        this.post(id);
      }
    }
  }

  private finish(id: number, response: JsonResponse): void {
    const pending = this.pending.get(id);
    if (pending !== undefined) {
      this.pending.delete(id);
      clearTimeout(pending.timer);
      pending.settle?.(response);
      this.sendWaiting(pending.body.type);
    }
  }

  /** The worker is free of a kind: the request of that kind still waiting goes in. */
  private sendWaiting(type: JsonRequestType): void {
    if (this.port === undefined || this.busyWith(type)) {
      return;
    }
    for (const [id, pending] of this.pending) {
      if (pending.body.type === type && !pending.posted) {
        this.post(id);
        return;
      }
    }
  }

  private failAll(failure: JsonFailure): void {
    this.port?.terminate();
    this.port = undefined;
    for (const id of [...this.pending.keys()]) {
      this.finish(id, { id, ok: false, failure });
    }
  }

  private receive(message: JsonWorkerMessage): void {
    const pending = this.pending.get(message.id);
    if (pending === undefined) {
      return;
    }
    if ('kind' in message) {
      const kind = pending.body.type;
      pending.timer ??= setTimeout(() => {
        this.finish(message.id, {
          id: message.id,
          ok: false,
          failure: { code: 'timeout', kind },
        });
        this.restart();
      }, this.limits[kind]);
      return;
    }
    this.finish(message.id, message);
  }
}
