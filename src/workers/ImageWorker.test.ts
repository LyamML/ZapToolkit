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
import { ImageWorkerQueue } from './ImageWorkerQueue';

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

  readonly received: ImageRequest[] = [];
  private stuck = false;
  private readonly queue: ImageWorkerQueue<string>;

  constructor(worker: ImageWorkerHost<string>) {
    this.queue = new ImageWorkerQueue(Promise.resolve(worker));
  }

  postMessage(request: ImageRequest, transfer: Transferable[] = []): void {
    this.transfers.push(transfer);
    this.received.push(request);
    if (this.silent) {
      // Stuck on its first image: the others wait behind it and never start.
      if (!this.stuck) {
        this.stuck = true;
        this.send({ id: request.id, kind: 'started' });
      }
      return;
    }
    void this.queue.accept(request, (message) => {
      this.send(message);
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

  it('after a time-out, fails the drawn pixels it cannot send again, and resends files', async () => {
    vi.useFakeTimers();
    try {
      const { processor, ports } = client(host(), 30_000);
      await processor.writable();
      portAt(ports, 0).silent = true;
      const image = { width: 10, height: 10, close: () => undefined } as unknown as ImageBitmap;

      const stuck = processor.process(request).catch((error: unknown) => error);
      const drawn = processor
        .process({ ...request, source: { kind: 'pixels', image } })
        .catch((error: unknown) => error);
      const behind = processor.process(request);
      vi.advanceTimersByTime(30_000);

      expect(await stuck).toMatchObject({ code: 'timeout' });
      expect(await drawn).toMatchObject({ code: 'cancelled' });
      expect(await behind).toMatchObject({ format: 'webp' });
      expect(portAt(ports, 1).received.map((sent) => sent.type)).toEqual(['process']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('fails a request that cannot reach the worker, instead of stopping the others', async () => {
    const processor = new ImageWorkerClient(() => {
      throw new Error('no worker');
    }, 30_000);

    await expect(processor.process(request)).rejects.toMatchObject({ code: 'unreadable' });
  });

  it('starts no worker once the page has closed', async () => {
    const { processor, ports } = client();
    processor.dispose();

    await expect(processor.process(request)).rejects.toMatchObject({ code: 'cancelled' });
    expect(ports).toHaveLength(0);
  });

  it('starts again when the page opens again (effects run twice in development)', async () => {
    const { processor, ports } = client();
    processor.dispose();
    processor.resume();

    await expect(processor.process(request)).resolves.toMatchObject({ format: 'webp' });
    expect(ports).toHaveLength(1);
  });
});

describe('ImageWorkerQueue', () => {
  it('starts one image at a time, so a waiting image is not timed (point 2)', async () => {
    let finish: () => void = () => undefined;
    const slow = new ImageWorkerHost(
      new ImagePipeline(
        {
          ...renderer,
          render: () =>
            new Promise<string>((resolve) => {
              finish = () => {
                resolve('canvas');
              };
            }),
        },
        new EncoderRouter<string>({
          native: new Set<OutputFormat>(['webp']),
          nativeEncoder: (format) => ({ format, encode: () => Promise.resolve(forgedWebp(false)) }),
          wasm: {},
          wasmAvailable: false,
        }),
        ImageLimits.standard(),
      ),
    );
    const queue = new ImageWorkerQueue(Promise.resolve(slow));
    const sent: string[] = [];
    const post = (message: ImageWorkerMessage): void => {
      sent.push(
        'kind' in message
          ? `${message.kind} ${String(message.id)}`
          : `answer ${String(message.id)}`,
      );
    };

    const first = queue.accept({ ...request, type: 'process', id: 1 }, post);
    void queue.accept({ ...request, type: 'process', id: 2 }, post);
    await vi.waitFor(() => {
      expect(sent).toEqual(['started 1']);
    });
    finish();
    await first;
    await vi.waitFor(() => {
      expect(sent.slice(0, 3)).toEqual(['started 1', 'answer 1', 'started 2']);
    });
  });

  it('answers encode-failed when the formats of the browser could not be probed', async () => {
    const queue = new ImageWorkerQueue<string>(Promise.reject(new Error('no canvas')));
    const sent: ImageWorkerMessage[] = [];

    await queue.accept({ type: 'probe', id: 7 }, (message) => {
      sent.push(message);
    });

    expect(sent).toEqual([
      { id: 7, kind: 'started' },
      { id: 7, ok: false, code: 'encode-failed' },
    ]);
  });
});
