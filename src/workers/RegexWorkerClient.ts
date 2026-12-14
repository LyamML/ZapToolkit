import type { RunResult } from '../engines/regex/RegexRunner';
import type {
  RegexFailure,
  RegexRunBody,
  RegexWorkerMessage,
  RegexWorkerRequest,
} from './regexProtocol';
import type { RequestWorkerPort } from './RequestWorkerClient';

export type RegexWorkerPort = RequestWorkerPort<RegexWorkerMessage>;

/** A run that gave no result; the page turns its failure into a sentence. */
export class RegexWorkerError extends Error {
  constructor(readonly failure: RegexFailure) {
    super(`Regex worker: ${failure.code}`);
  }
}

/** A pattern gets 2 seconds on a text: plenty for a sane one, and the page is told at once. */
export const REGEX_TIME_LIMIT_MS = 2000;

interface Running {
  readonly id: number;
  readonly resolve: (result: RunResult) => void;
  readonly reject: (error: RegexWorkerError) => void;
  timer: ReturnType<typeof setTimeout> | undefined;
}

/**
 * Talks to the regex tester's Web Worker, one run at a time. Unlike the other workers, a
 * newer run does not wait for the one still going: that one may be stuck backtracking, so
 * the worker is stopped and the newer run starts in a fresh one. Past the time limit, the
 * worker is stopped too, the only way to end a run stuck inside the regex engine.
 */
export class RegexWorkerClient {
  #port: RegexWorkerPort | undefined;
  #running: Running | undefined;
  #nextId = 1;

  constructor(
    private readonly startWorker: () => RegexWorkerPort,
    private readonly limitMs = REGEX_TIME_LIMIT_MS,
  ) {}

  /**
   * Runs a pattern on a text; a run still going fails with `superseded`.
   * @throws {RegexWorkerError} with the failure.
   */
  run(body: RegexRunBody): Promise<RunResult> {
    if (this.#running !== undefined) this.#stop({ code: 'superseded' });
    const id = this.#nextId;
    this.#nextId += 1;
    return new Promise<RunResult>((resolve, reject) => {
      this.#running = { id, resolve, reject, timer: undefined };
      const request: RegexWorkerRequest = { ...body, id };
      let port: RegexWorkerPort;
      try {
        port = this.#connect();
      } catch {
        this.#stop({ code: 'worker-failed' });
        return;
      }
      port.postMessage(request);
    });
  }

  /** Stops the worker; a run still going fails. Called when the page closes. */
  dispose(): void {
    this.#stop({ code: 'superseded' });
  }

  #connect(): RegexWorkerPort {
    if (this.#port !== undefined) return this.#port;
    const port = this.startWorker();
    port.addEventListener('message', (event) => {
      if (port === this.#port) this.#receive(event.data);
    });
    // The worker could not start or crashed: nothing more will come from it.
    port.addEventListener('error', () => {
      if (port === this.#port) this.#stop({ code: 'worker-failed' });
    });
    this.#port = port;
    return port;
  }

  #receive(message: RegexWorkerMessage): void {
    const running = this.#running;
    if (running?.id !== message.id) return;
    if ('kind' in message) {
      running.timer ??= setTimeout(() => {
        this.#stop({ code: 'timeout', limitMs: this.limitMs });
      }, this.limitMs);
      return;
    }
    clearTimeout(running.timer);
    this.#running = undefined;
    if (message.ok) running.resolve(message.result);
    else running.reject(new RegexWorkerError(message.failure));
  }

  /** Ends the worker and fails the run still going; the next run starts a fresh worker. */
  #stop(failure: RegexFailure): void {
    this.#port?.terminate();
    this.#port = undefined;
    const running = this.#running;
    this.#running = undefined;
    if (running !== undefined) {
      clearTimeout(running.timer);
      running.reject(new RegexWorkerError(failure));
    }
  }

  /** A client of the real worker, bundled by Vite as a separate file. */
  static forBrowser(): RegexWorkerClient {
    return new RegexWorkerClient(
      () => new Worker(new URL('./regex.worker.ts', import.meta.url), { type: 'module' }),
    );
  }
}
