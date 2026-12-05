import { PdfError } from '../engines/pdf/PdfError';
import type { NamedSequence, OpenedSource, PdfGateway } from '../engines/pdf/PdfGateway';
import type { PageSequence } from '../engines/pdf/PageSequence';
import type { PdfRequestBody, PdfResponse } from './pdfProtocol';

/** The part of a `Worker` the client uses; a fake can stand in for it in tests. */
export interface WorkerPort {
  postMessage(message: unknown): void;
  addEventListener(type: 'message', listener: (event: MessageEvent<PdfResponse>) => void): void;
  terminate(): void;
}

interface Pending {
  resolve(response: PdfResponse): void;
}

/** Talks to the PDF Web Worker: one promise per request, matched by id. */
export class PdfWorkerClient implements PdfGateway {
  private nextId = 1;
  private readonly pending = new Map<number, Pending>();
  private port: WorkerPort | undefined;

  /** The worker starts on the first request, and again after `dispose()` if needed. */
  constructor(private readonly startWorker: () => WorkerPort) {}

  /** A client of the real worker, bundled by Vite as a separate file. */
  static forBrowser(): PdfWorkerClient {
    return new PdfWorkerClient(
      () => new Worker(new URL('./pdf.worker.ts', import.meta.url), { type: 'module' }),
    );
  }

  async open(file: Blob, name: string): Promise<OpenedSource> {
    const response = await this.send({ type: 'open', file, name });
    if (!('source' in response)) {
      throw new PdfError('unreadable', 'Unexpected answer from the worker', { fileName: name });
    }
    return response.source;
  }

  async build(sequence: PageSequence): Promise<Uint8Array> {
    return this.bytesOf(await this.send({ type: 'build', pages: sequence.toData() }));
  }

  async split(parts: readonly NamedSequence[]): Promise<Uint8Array> {
    const body = parts.map((part) => ({ name: part.name, pages: part.sequence.toData() }));
    return this.bytesOf(await this.send({ type: 'split', parts: body }));
  }

  forget(sourceId: string): void {
    void this.send({ type: 'forget', sourceId }).catch(() => undefined);
  }

  /** Stops the worker: the files it held are gone, pending requests fail. */
  dispose(): void {
    this.port?.terminate();
    this.port = undefined;
    for (const pending of this.pending.values()) {
      pending.resolve({ id: 0, ok: false, code: 'write-failed' });
    }
    this.pending.clear();
  }

  private connect(): WorkerPort {
    if (this.port === undefined) {
      const port = this.startWorker();
      port.addEventListener('message', (event) => {
        this.receive(event.data);
      });
      this.port = port;
    }
    return this.port;
  }

  private send(body: PdfRequestBody): Promise<PdfResponse> {
    const id = this.nextId;
    this.nextId += 1;
    return new Promise<PdfResponse>((resolve, reject) => {
      this.pending.set(id, {
        resolve: (response) => {
          if (response.ok) {
            resolve(response);
          } else {
            const options = response.fileName === undefined ? {} : { fileName: response.fileName };
            reject(new PdfError(response.code, `Worker answered ${response.code}`, options));
          }
        },
      });
      this.connect().postMessage({ ...body, id });
    });
  }

  private receive(response: PdfResponse): void {
    const pending = this.pending.get(response.id);
    this.pending.delete(response.id);
    pending?.resolve(response);
  }

  private bytesOf(response: PdfResponse): Uint8Array {
    if (!('bytes' in response)) {
      throw new PdfError('write-failed', 'Unexpected answer from the worker');
    }
    return response.bytes;
  }
}
