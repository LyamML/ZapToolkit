import type { OutputFormat } from '../engines/image/EncodeSettings';
import { ImageError } from '../engines/image/ImageError';
import type { PipelineHooks, PipelineResult } from '../engines/image/ImagePipeline';
import type { ImageProcessor, ProcessRequest } from '../engines/image/ImageProcessor';
import type { ImageRequestBody, ImageResponse, ImageWorkerMessage } from './imageProtocol';

/** The part of a `Worker` the client uses; a fake can stand in for it in tests. */
export interface ImageWorkerPort {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  addEventListener(
    type: 'message',
    listener: (event: MessageEvent<ImageWorkerMessage>) => void,
  ): void;
  addEventListener(type: 'error', listener: () => void): void;
  terminate(): void;
}

type Answer = ImageResponse & { ok: true };

interface Pending {
  readonly body: ImageRequestBody;
  readonly hooks: PipelineHooks;
  resolve(response: Answer): void;
  reject(error: ImageError): void;
  /** Set once the worker has started the request. */
  timer: ReturnType<typeof setTimeout> | undefined;
}

/**
 * Talks to the image Web Worker (implements the `ImageProcessor` port for the page). Each
 * request has a time limit (30 s, D-050), counted from the moment the worker starts it. Past
 * it, the request fails alone with `timeout`: the worker is stopped (the only way to end a
 * decoding or an encoding stuck on a crafted image, and to give back WebAssembly memory) and
 * the other requests go on in a fresh one.
 */
export class ImageWorkerClient implements ImageProcessor {
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();
  private port: ImageWorkerPort | undefined;
  /** Set when the page closes: no worker starts again after that. */
  private disposed = false;

  constructor(
    private readonly startWorker: () => ImageWorkerPort,
    private readonly timeoutMs: number,
  ) {}

  /** A client of the real worker, bundled by Vite as a separate file. */
  static forBrowser(timeoutMs: number): ImageWorkerClient {
    return new ImageWorkerClient(
      () => new Worker(new URL('./image.worker.ts', import.meta.url), { type: 'module' }),
      timeoutMs,
    );
  }

  async writable(): Promise<Set<OutputFormat>> {
    const answer = await this.send({ type: 'probe' }, {});
    return new Set('writable' in answer ? answer.writable : []);
  }

  async process(request: ProcessRequest, hooks: PipelineHooks = {}): Promise<PipelineResult> {
    const answer = await this.send({ type: 'process', ...request }, hooks);
    if (!('result' in answer)) {
      throw new ImageError('encode-failed', 'The worker gave no image');
    }
    return answer.result;
  }

  cancelAll(): void {
    this.failAll(new ImageError('cancelled', 'Cancelled'));
  }

  /**
   * The page opens again (React runs the effects of a page twice in development): workers may
   * start again. A page that stays closed never calls it.
   */
  resume(): void {
    this.disposed = false;
  }

  /** Stops the worker; waiting requests fail. Called when the page closes. */
  dispose(): void {
    this.disposed = true;
    this.failAll(new ImageError('cancelled', 'The image worker was stopped'));
  }

  private send(body: ImageRequestBody, hooks: PipelineHooks): Promise<Answer> {
    if (this.disposed) {
      return Promise.reject(new ImageError('cancelled', 'The image worker was stopped'));
    }
    const id = this.nextId;
    this.nextId += 1;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { body, hooks, resolve, reject, timer: undefined });
      this.post(id);
    });
  }

  private post(id: number): void {
    const pending = this.pending.get(id);
    if (pending === undefined) {
      return;
    }
    const { body } = pending;
    // Pixels drawn by the page move to the worker instead of being copied.
    const transfer =
      body.type === 'process' && body.source.kind === 'pixels' ? [body.source.image] : [];
    try {
      this.connect().postMessage({ ...body, id }, transfer);
    } catch {
      // A worker that cannot start, or pixels that cannot move: this request ends here.
      this.fail(id, new ImageError('unreadable', 'The image could not reach the worker'));
    }
  }

  private connect(): ImageWorkerPort {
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
          this.failAll(new ImageError('unreadable', 'The image worker failed'));
        }
      });
      this.port = port;
    }
    return this.port;
  }

  /** Ends the current worker; the requests still waiting start again in a fresh one. */
  private restart(): void {
    this.port?.terminate();
    this.port = undefined;
    for (const [id, pending] of [...this.pending]) {
      clearTimeout(pending.timer);
      pending.timer = undefined;
      const { body } = pending;
      if (body.type === 'process' && body.source.kind === 'pixels') {
        // Its pixels went to the stopped worker and cannot be sent again: the page draws the
        // SVG anew on the next run ("Optimize" again).
        this.fail(id, new ImageError('cancelled', 'The worker was stopped'));
      } else {
        this.post(id);
      }
    }
  }

  private fail(id: number, error: ImageError): void {
    const pending = this.pending.get(id);
    if (pending !== undefined) {
      this.pending.delete(id);
      clearTimeout(pending.timer);
      pending.reject(error);
    }
  }

  private failAll(error: ImageError): void {
    this.port?.terminate();
    this.port = undefined;
    for (const id of [...this.pending.keys()]) {
      this.fail(id, error);
    }
  }

  private receive(message: ImageWorkerMessage): void {
    const pending = this.pending.get(message.id);
    if (pending === undefined) {
      return;
    }
    if ('kind' in message) {
      if (message.kind === 'encoder-loading') {
        pending.hooks.encoderLoading?.(message.format);
        return;
      }
      pending.timer ??= setTimeout(() => {
        this.fail(message.id, new ImageError('timeout', 'The image took too long'));
        this.restart();
      }, this.timeoutMs);
      return;
    }
    this.pending.delete(message.id);
    clearTimeout(pending.timer);
    if (message.ok) {
      pending.resolve(message);
    } else {
      const options = message.format === undefined ? {} : { format: message.format };
      pending.reject(new ImageError(message.code, 'The worker could not write the image', options));
    }
  }
}
