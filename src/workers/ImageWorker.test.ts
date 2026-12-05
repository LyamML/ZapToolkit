// @vitest-environment node
import type { OutputFormat } from '../engines/image/EncodeSettings';
import { EncoderRouter } from '../engines/image/EncoderRouter';
import { forgedPng, forgedWebp } from '../engines/image/forgedFiles';
import { ImageError } from '../engines/image/ImageError';
import { ImageLimits } from '../engines/image/ImageLimits';
import { ImagePipeline, type ImageRenderer } from '../engines/image/ImagePipeline';
import type { ProcessRequest, ProcessSource } from '../engines/image/ImageProcessor';
import type { ImageRequest, ImageWorkerMessage } from './imageProtocol';
import { ImageWorkerClient, type ImageWorkerPort } from './ImageWorkerClient';
import { ImageWorkerHost } from './ImageWorkerHost';

/** A renderer that "decodes" any source as 400 × 300 and draws nothing. */
const renderer: ImageRenderer<ProcessSource, string> = {
  decode: (source) =>
    source.kind === 'file' && source.file.size === 0
      ? Promise.reject(new Error('empty'))
      : Promise.resolve({ width: 400, height: 300, close: () => undefined }),
  render: () => Promise.resolve('canvas'),
  release: () => undefined,
};

function host(wasm: () => Promise<never> = () => Promise.reject(new Error('no wasm'))) {
  const router = new EncoderRouter<string>({
    native: new Set<OutputFormat>(['png', 'webp']),
    nativeEncoder: (format) => ({
      format,
      encode: () => Promise.resolve(format === 'png' ? forgedPng([]) : forgedWebp(false)),
    }),
    wasm: { avif: wasm },
    wasmAvailable: true,
  });
  return new ImageWorkerHost(new ImagePipeline(renderer, router, ImageLimits.standard()));
}

/** Stands in for a real Worker: same message flow, same thread. */
class InProcessPort implements ImageWorkerPort {
  terminated = false;
  /** Starts every request and never answers, like a worker stuck on a crafted image. */
  silent = false;
  readonly transfers: unknown[][] = [];
  private message: ((event: MessageEvent<ImageWorkerMessage>) => void) | undefined;
  private failure: (() => void) | undefined;

  constructor(private readonly worker: ImageWorkerHost<string>) {}

  postMessage(request: ImageRequest, transfer: Transferable[] = []): void {
    this.transfers.push(transfer);
    this.send({ id: request.id, kind: 'started' });
    if (this.silent) {
      return;
    }
    void this.worker
      .handle(request, (message) => {
        this.send(message);
      })
      .then((response) => {
        this.send(response);
      });
  }

  addEventListener(
    type: 'message' | 'error',
    listener: (event: MessageEvent<ImageWorkerMessage>) => void,
  ): void {
    if (type === 'message') {
      this.message = listener;
    } else {
      this.failure = listener as () => void;
    }
  }

  crash(): void {
    this.failure?.();
  }

  terminate(): void {
    this.terminated = true;
  }

  private send(data: ImageWorkerMessage): void {
    if (!this.terminated) {
      this.message?.({ data } as MessageEvent<ImageWorkerMessage>);
    }
  }
}

function portAt(ports: readonly InProcessPort[], index: number): InProcessPort {
  const port = ports[index];
  if (port === undefined) {
    throw new Error(`No worker ${String(index)} started`);
  }
  return port;
}

function client(worker = host(), timeoutMs = 30_000) {
  const ports: InProcessPort[] = [];
  const processor = new ImageWorkerClient(() => {
    const port = new InProcessPort(worker);
    ports.push(port);
    return port;
  }, timeoutMs);
  return { processor, ports };
}

const request: ProcessRequest = {
  source: { kind: 'file', file: new Blob([forgedPng(['tEXt'])]) },
  sourceFormat: 'png',
  output: 'webp',
  quality: 80,
  size: { kind: 'longest', side: 200 },
  background: '#FFFFFF',
  enlarge: false,
};

describe('image worker, client and host', () => {
  it('writes an image off the main thread', async () => {
    const { processor } = client();

    const result = await processor.process(request);

    expect(result).toMatchObject({ format: 'webp', width: 200, height: 150, kept: false });
  });

  it('tells which formats can be written', async () => {
    const { processor } = client();

    expect(await processor.writable()).toEqual(new Set(['png', 'webp', 'avif']));
  });

  it('carries the error code, and the format, back to the page (E14)', async () => {
    const { processor } = client();
    const loading = vi.fn();

    const error = await processor
      .process({ ...request, output: 'avif' }, { encoderLoading: loading })
      .catch((caught: unknown) => caught);

    expect(loading).toHaveBeenCalledWith('avif');
    expect(error).toBeInstanceOf(ImageError);
    expect(error).toMatchObject({ code: 'encoder-unavailable', format: 'avif' });
  });

  it('turns an unexpected failure into encode-failed, without its details', async () => {
    const { processor } = client(host(() => Promise.resolve({} as never)));

    await expect(processor.process({ ...request, output: 'avif' })).rejects.toMatchObject({
      code: 'encode-failed',
    });
  });

  it('refuses an image the browser cannot decode (E4)', async () => {
    const { processor } = client();

    await expect(
      processor.process({ ...request, source: { kind: 'file', file: new Blob([]) } }),
    ).rejects.toMatchObject({ code: 'unreadable' });
  });

  it('moves the pixels drawn by the page instead of copying them', async () => {
    const { processor, ports } = client();
    const image = { width: 10, height: 10, close: () => undefined } as unknown as ImageBitmap;

    await processor.process({ ...request, source: { kind: 'pixels', image } });

    expect(ports[0]?.transfers).toEqual([[image]]);
  });

  it('stops a stuck worker after its time limit and starts a fresh one (E6)', async () => {
    vi.useFakeTimers();
    try {
      const { processor, ports } = client(host(), 30_000);
      const stuck = processor.process(request);
      portAt(ports, 0).silent = true;
      // The first port answers before `silent` is set: start a second, stuck request.
      await stuck;
      const second = processor.process(request).catch((error: unknown) => error);

      vi.advanceTimersByTime(30_000);

      expect(await second).toMatchObject({ code: 'timeout' });
      expect(ports[0]?.terminated).toBe(true);
      expect(await processor.process(request)).toMatchObject({ format: 'webp' });
      expect(ports).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('cancels everything under way, and fails all when the worker crashes', async () => {
    const { processor, ports } = client();
    await processor.writable();
    portAt(ports, 0).silent = true;

    const cancelled = processor.process(request).catch((error: unknown) => error);
    processor.cancelAll();
    expect(await cancelled).toMatchObject({ code: 'cancelled' });

    const crashed = processor.process(request).catch((error: unknown) => error);
    portAt(ports, 1).silent = true;
    portAt(ports, 1).crash();
    expect(await crashed).toMatchObject({ code: 'unreadable' });

    processor.dispose();
  });
});
