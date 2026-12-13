/** The part of a `Worker` a client uses; a fake stands in for it in tests. */
export interface RequestWorkerPort<Message> {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  addEventListener(type: 'message', listener: (event: MessageEvent<Message>) => void): void;
  addEventListener(type: 'error', listener: () => void): void;
  terminate(): void;
}

/** The failures every request worker can give, whatever its own failures are. */
export type CommonFailure<Type extends string> =
  /** Past the time limit: the worker was stopped. */
  | { readonly code: 'timeout'; readonly kind: Type }
  /** The worker could not start or crashed. */
  | { readonly code: 'worker-failed' }
  /** A newer request of the same kind took its place. */
  | { readonly code: 'superseded' };

/** The answer of the worker to a request. */
export type WorkerResponse<Result, Failure> =
  | { readonly id: number; readonly ok: true; readonly result: Result }
  | { readonly id: number; readonly ok: false; readonly failure: Failure };

/** Sent as soon as the worker takes a request up: its time limit starts then. */
export interface WorkerStarted {
  readonly id: number;
  readonly kind: 'started';
}

/** Sent now and then by a long request, so that its time limit counts the time of each step. */
export interface WorkerProgress {
  readonly id: number;
  readonly kind: 'progress';
  readonly progress: unknown;
}

export type WorkerMessage<Failure> =
  WorkerStarted | WorkerProgress | WorkerResponse<unknown, Failure>;

/** What a client needs to know of its protocol. */
export interface RequestWorkerSetup<Type extends string, Failure> {
  readonly startWorker: () => RequestWorkerPort<WorkerMessage<Failure>>;
  /** Time limit of each kind of request, in milliseconds. */
  readonly limits: Readonly<Record<Type, number>>;
  /** A failure of the client itself, in the failures of the protocol. */
  readonly failure: (failure: CommonFailure<Type>) => Failure;
  /** The error a failed request rejects with. */
  readonly error: (failure: Failure) => Error;
  /**
   * Called for each progress message of a request. It returns the time the next step may
   * take, in milliseconds, which replaces the time left; `undefined` keeps the timer as is.
   */
  readonly onProgress?: (type: Type, progress: unknown) => number | undefined;
  /**
   * Buffers of a request to move to the worker rather than copy; only for kinds that are
   * never posted twice (a restart after a time limit would send a moved, empty buffer).
   */
  readonly transfer?: (body: { readonly type: Type }) => Transferable[];
}

interface Pending<Body, Failure> {
  readonly body: Body;
  /** Settles the caller's promise; empty once a newer request has replaced it. */
  settle: ((response: WorkerResponse<unknown, Failure>) => void) | undefined;
  /** Set once the worker has started the request. */
  timer: ReturnType<typeof setTimeout> | undefined;
  /** Sent to the worker; a request waits while one of its kind is there. */
  posted: boolean;
}

/**
 * Talks to a Web Worker that answers typed requests. One request of each kind in the worker
 * at a time: a new one replaces the one still waiting (it fails with `superseded`) and is
 * sent only when the worker is done with the previous one, so typing never piles work up.
 * Each request has a time limit counted from the moment the worker starts it; past it, the
 * request fails with `timeout`, the worker is stopped (the only way to end a parse stuck on
 * a crafted input) and the other requests go on in a fresh one.
 */
export class RequestWorkerClient<
  Body extends { readonly type: Type },
  Results extends Readonly<Record<Type, unknown>>,
  Failure,
  Type extends string = Body['type'],
> {
  private nextId = 1;
  private readonly pending = new Map<number, Pending<Body, Failure>>();
  private port: RequestWorkerPort<WorkerMessage<Failure>> | undefined;

  constructor(private readonly setup: RequestWorkerSetup<Type, Failure>) {}

  /**
   * Sends a request; a request of the same kind still waiting is replaced.
   * @throws the error of the setup, with the failure.
   */
  request<T extends Type>(body: Body & { readonly type: T }): Promise<Results[T]> {
    for (const [waitingId, pending] of [...this.pending]) {
      if (pending.body.type === body.type && pending.settle !== undefined) {
        const settle = pending.settle;
        pending.settle = undefined;
        if (!pending.posted) {
          this.pending.delete(waitingId);
        }
        settle({ id: 0, ok: false, failure: this.setup.failure({ code: 'superseded' }) });
      }
    }
    const id = this.nextId;
    this.nextId += 1;
    return new Promise<Results[T]>((resolve, reject) => {
      this.pending.set(id, {
        body,
        timer: undefined,
        posted: false,
        settle: (response) => {
          if (response.ok) {
            resolve(response.result as Results[T]);
          } else {
            reject(this.setup.error(response.failure));
          }
        },
      });
      if (!this.busyWith(body.type)) {
        this.post(id);
      }
    });
  }

  /** Stops the worker; waiting requests fail. Called when the page closes. */
  dispose(): void {
    this.failAll(this.setup.failure({ code: 'worker-failed' }));
  }

  /** Whether the worker is still on a request of this kind. */
  private busyWith(type: Type): boolean {
    return [...this.pending.values()].some(
      (pending) => pending.posted && pending.body.type === type,
    );
  }

  private post(id: number): void {
    const pending = this.pending.get(id);
    if (pending !== undefined) {
      pending.posted = true;
      const message = { ...pending.body, id };
      const { transfer } = this.setup;
      if (transfer === undefined) this.connect().postMessage(message);
      else this.connect().postMessage(message, transfer(pending.body));
    }
  }

  private connect(): RequestWorkerPort<WorkerMessage<Failure>> {
    if (this.port === undefined) {
      const port = this.setup.startWorker();
      port.addEventListener('message', (event) => {
        if (port === this.port) {
          this.receive(event.data);
        }
      });
      // The worker could not start or crashed: nothing more will come from it.
      port.addEventListener('error', () => {
        if (port === this.port) {
          this.failAll(this.setup.failure({ code: 'worker-failed' }));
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

  private finish(id: number, response: WorkerResponse<unknown, Failure>): void {
    const pending = this.pending.get(id);
    if (pending !== undefined) {
      this.pending.delete(id);
      clearTimeout(pending.timer);
      pending.settle?.(response);
      this.sendWaiting(pending.body.type);
    }
  }

  /** The worker is free of a kind: the request of that kind still waiting goes in. */
  private sendWaiting(type: Type): void {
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

  private failAll(failure: Failure): void {
    this.port?.terminate();
    this.port = undefined;
    for (const id of [...this.pending.keys()]) {
      this.finish(id, { id, ok: false, failure });
    }
  }

  private receive(message: WorkerMessage<Failure>): void {
    const pending = this.pending.get(message.id);
    if (pending === undefined) {
      return;
    }
    if ('kind' in message) {
      const kind = pending.body.type;
      if (message.kind === 'started') {
        this.arm(message.id, pending, this.setup.limits[kind]);
        return;
      }
      const next = this.setup.onProgress?.(kind, message.progress);
      if (next !== undefined && pending.timer !== undefined) {
        clearTimeout(pending.timer);
        pending.timer = undefined;
        this.arm(message.id, pending, next);
      }
      return;
    }
    this.finish(message.id, message);
  }

  /** Starts the time limit of a request, unless it already runs. */
  private arm(id: number, pending: Pending<Body, Failure>, limit: number): void {
    const kind = pending.body.type;
    pending.timer ??= setTimeout(() => {
      this.finish(id, {
        id,
        ok: false,
        failure: this.setup.failure({ code: 'timeout', kind }),
      });
      this.restart();
    }, limit);
  }
}
