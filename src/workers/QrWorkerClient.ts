import type { QrDecoder } from '../engines/qr/QrDecoder';
import { QrError } from '../engines/qr/QrError';
import type { FoundQrCode } from '../engines/qr/QrFinder';
import type { RgbaImage } from '../engines/qr/RgbaImage';
import type { QrRequestBody, QrResponse, QrWorkerMessage } from './qrProtocol';

/** The part of a `Worker` the client uses; a fake can stand in for it in tests. */
export interface QrWorkerPort {
  postMessage(message: unknown): void;
  addEventListener(type: 'message', listener: (event: MessageEvent<QrWorkerMessage>) => void): void;
  addEventListener(type: 'error', listener: () => void): void;
  terminate(): void;
}

/** What an image file was found to hold. */
export interface ReadImage {
  readonly width: number;
  readonly height: number;
  /** Codes in reading order, boxes in pixels of the file. */
  readonly codes: readonly FoundQrCode[];
}

interface Pending {
  readonly body: QrRequestBody;
  resolve(response: QrResponse & { ok: true }): void;
  reject(error: QrError): void;
  /** Set once the worker has started the request. */
  timer: ReturnType<typeof setTimeout> | undefined;
}

/**
 * Talks to the QR Web Worker. Each request has a time limit (10 s, D-043), counted from the
 * moment the worker starts it. A request past its limit fails alone with `decode-timeout`: the
 * worker is stopped (the only way to end a decoding stuck on a crafted image) and the other
 * requests go on in a fresh one. Reading a new image stops the reading of the previous one
 * the same way, so two large images are never decoded at once.
 */
export class QrWorkerClient implements QrDecoder {
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();
  private port: QrWorkerPort | undefined;

  constructor(
    private readonly startWorker: () => QrWorkerPort,
    private readonly timeoutMs: number,
  ) {}

  /** A client of the real worker, bundled by Vite as a separate file. */
  static forBrowser(timeoutMs: number): QrWorkerClient {
    return new QrWorkerClient(
      () => new Worker(new URL('./qr.worker.ts', import.meta.url), { type: 'module' }),
      timeoutMs,
    );
  }

  async decode(image: RgbaImage): Promise<string[]> {
    const response = await this.send({ type: 'decode', image });
    return response.codes.map(({ text }) => text);
  }

  /**
   * Reads an image file; a reading still under way is stopped (only the last image counts).
   * @throws QrError `image-unreadable` or `decode-timeout`.
   */
  async read(file: Blob): Promise<ReadImage> {
    const replaced = [...this.pending].filter(([, pending]) => pending.body.type === 'read');
    if (replaced.length > 0) {
      for (const [id] of replaced) {
        this.fail(id, new QrError('image-unreadable', 'A newer image replaced this one'));
      }
      this.restart();
    }
    const { width, height, codes } = await this.send({ type: 'read', file });
    return { width, height, codes };
  }

  /** Stops the worker; waiting requests fail. Called when the page closes. */
  dispose(): void {
    this.failAll(new QrError('image-unreadable', 'The QR worker was stopped'));
  }

  private send(body: QrRequestBody): Promise<QrResponse & { ok: true }> {
    const id = this.nextId;
    this.nextId += 1;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { body, resolve, reject, timer: undefined });
      this.post(id);
    });
  }

  private post(id: number): void {
    const pending = this.pending.get(id);
    if (pending !== undefined) {
      this.connect().postMessage({ ...pending.body, id });
    }
  }

  private connect(): QrWorkerPort {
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
          this.failAll(new QrError('image-unreadable', 'The QR worker failed'));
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
    for (const [id, pending] of this.pending) {
      clearTimeout(pending.timer);
      pending.timer = undefined;
      this.post(id);
    }
  }

  private fail(id: number, error: QrError): void {
    const pending = this.pending.get(id);
    if (pending !== undefined) {
      this.pending.delete(id);
      clearTimeout(pending.timer);
      pending.reject(error);
    }
  }

  private failAll(error: QrError): void {
    this.port?.terminate();
    this.port = undefined;
    for (const id of [...this.pending.keys()]) {
      this.fail(id, error);
    }
  }

  private receive(message: QrWorkerMessage): void {
    const pending = this.pending.get(message.id);
    if (pending === undefined) {
      return;
    }
    if ('kind' in message) {
      pending.timer ??= setTimeout(() => {
        this.fail(message.id, new QrError('decode-timeout', 'Reading took too long'));
        this.restart();
      }, this.timeoutMs);
      return;
    }
    this.pending.delete(message.id);
    clearTimeout(pending.timer);
    if (message.ok) {
      pending.resolve(message);
    } else {
      pending.reject(new QrError(message.code, 'The worker could not read the image'));
    }
  }
}
