// @vitest-environment node
import { QrError } from '../engines/qr/QrError';
import type { FoundQrCode, QrFinder } from '../engines/qr/QrFinder';
import { QrLibDecoder } from '../engines/qr/QrLibDecoder';
import { QrLibEncoder } from '../engines/qr/QrLibEncoder';
import type { RgbaImage } from '../engines/qr/RgbaImage';
import { composeImages, renderMatrix } from '../engines/qr/testing';
import type { QrRequest, QrWorkerMessage } from './qrProtocol';
import { QrWorkerClient, type QrWorkerPort } from './QrWorkerClient';
import { QrWorkerHost, type DecodedPixels, type PixelReader } from './QrWorkerHost';

const encoder = new QrLibEncoder();

/** "Decodes" a Blob by looking its image up; the size limit halves the image's boxes. */
function pixelsOf(images: Map<Blob, RgbaImage>): PixelReader & { sides: (number | undefined)[] } {
  const sides: (number | undefined)[] = [];
  return {
    sides,
    read(file: Blob, maxSide?: number): Promise<DecodedPixels> {
      sides.push(maxSide);
      const image = images.get(file);
      if (image === undefined) {
        return Promise.reject(new Error('not an image'));
      }
      return Promise.resolve({ image, width: image.width, height: image.height, scale: 1 });
    },
  };
}

/** Stands in for a real Worker: same message flow, same thread. */
class InProcessPort implements QrWorkerPort {
  terminated = false;
  /** Starts every request and never answers, like a worker stuck on a crafted image. */
  silent = false;
  /** Busy elsewhere: requests wait, not even started, until `release()`. */
  busy = false;
  private readonly waiting: QrRequest[] = [];
  private message: ((event: MessageEvent<QrWorkerMessage>) => void) | undefined;
  private failure: (() => void) | undefined;

  constructor(private readonly host: QrWorkerHost) {}

  postMessage(request: QrRequest): void {
    if (this.busy) {
      this.waiting.push(request);
      return;
    }
    this.send({ id: request.id, kind: 'started' });
    if (this.silent) {
      return;
    }
    void this.host.handle(request).then((response) => {
      this.send(response);
    });
  }

  release(): void {
    this.busy = false;
    for (const request of this.waiting.splice(0)) {
      this.postMessage(request);
    }
  }

  addEventListener(
    type: 'message' | 'error',
    listener: (event: MessageEvent<QrWorkerMessage>) => void,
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

  private send(message: QrWorkerMessage): void {
    if (!this.terminated) {
      this.message?.({ data: message } as MessageEvent<QrWorkerMessage>);
    }
  }
}

describe('QrWorkerHost', () => {
  it('finds the codes in pixels drawn by the page', async () => {
    const image = renderMatrix(encoder.encode('hello', 'M'));
    const host = new QrWorkerHost(new QrLibDecoder(), pixelsOf(new Map()));

    const response = await host.handle({ id: 1, type: 'decode', image });

    expect(response).toMatchObject({ id: 1, ok: true, codes: [{ text: 'hello' }] });
  });

  it('reads every code of an image file, in reading order, with their boxes', async () => {
    const one = renderMatrix(encoder.encode('one', 'M'), { scale: 3 });
    const two = renderMatrix(encoder.encode('two', 'M'), { scale: 3 });
    const sheet = composeImages(400, 200, [
      { image: two, x: 300 - two.width, y: 10 },
      { image: one, x: 10, y: 10 },
    ]);
    const file = new Blob(['sheet']);
    const host = new QrWorkerHost(new QrLibDecoder(), pixelsOf(new Map([[file, sheet]])));

    const response = await host.handle({ id: 2, type: 'read', file });

    expect(response.ok && response.codes.map(({ text }) => text)).toEqual(['one', 'two']);
    expect(response).toMatchObject({ width: 400, height: 200 });
  });

  it('searches a smaller copy first, then the full image when it found nothing', async () => {
    const file = new Blob(['photo']);
    const image: RgbaImage = { width: 4000, height: 3000, data: new Uint8ClampedArray(4) };
    const calls: number[] = [];
    const finder: QrFinder = {
      decode: () => Promise.resolve([]),
      find: (pixels): Promise<FoundQrCode[]> => {
        calls.push(pixels.width);
        const found =
          pixels.width === 4000
            ? [{ text: 'small', box: { x: 40, y: 40, width: 20, height: 20 } }]
            : [];
        return Promise.resolve(found);
      },
    };
    const reader: PixelReader = {
      read: (_file, maxSide) =>
        Promise.resolve(
          maxSide === undefined
            ? { image, width: 4000, height: 3000, scale: 1 }
            : {
                image: { ...image, width: 2048, height: 1536 },
                width: 4000,
                height: 3000,
                scale: 0.512,
              },
        ),
    };

    const response = await new QrWorkerHost(finder, reader).handle({ id: 3, type: 'read', file });

    expect(calls).toEqual([2048, 4000]);
    expect(response).toMatchObject({ ok: true, codes: [{ text: 'small', box: { x: 40 } }] });
  });

  it('gives the boxes in pixels of the file when the copy was scaled down', async () => {
    const finder: QrFinder = {
      decode: () => Promise.resolve([]),
      find: () => Promise.resolve([{ text: 'a', box: { x: 10, y: 20, width: 30, height: 40 } }]),
    };
    const image: RgbaImage = { width: 2, height: 2, data: new Uint8ClampedArray(16) };
    const reader: PixelReader = {
      read: () => Promise.resolve({ image, width: 8, height: 8, scale: 0.5 }),
    };

    const response = await new QrWorkerHost(finder, reader).handle({
      id: 4,
      type: 'read',
      file: new Blob([]),
    });

    expect(response).toMatchObject({ codes: [{ box: { x: 20, y: 40, width: 60, height: 80 } }] });
  });

  it('answers with a code only when the image cannot be decoded (E12)', async () => {
    const host = new QrWorkerHost(new QrLibDecoder(), pixelsOf(new Map()));

    expect(await host.handle({ id: 5, type: 'read', file: new Blob(['broken']) })).toEqual({
      id: 5,
      ok: false,
      code: 'image-unreadable',
    });
  });
});

describe('QrWorkerClient', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const BLANK: RgbaImage = { width: 1, height: 1, data: new Uint8ClampedArray(4) };

  /**
   * `stuck` makes the next workers answer nothing, like one looping on a crafted image;
   * `busy` makes them hold every request until released.
   */
  function setUp(images = new Map<Blob, RgbaImage>()) {
    const ports: InProcessPort[] = [];
    const control = { stuck: false, busy: false };
    const client = new QrWorkerClient(() => {
      const port = new InProcessPort(new QrWorkerHost(new QrLibDecoder(), pixelsOf(images)));
      port.silent = control.stuck;
      port.busy = control.busy;
      ports.push(port);
      return port;
    }, 10_000);
    return { client, ports, control };
  }

  it('decodes pixels through the worker', async () => {
    const { client } = setUp();

    expect(await client.decode(renderMatrix(encoder.encode('via worker', 'M')))).toEqual([
      'via worker',
    ]);
  });

  it('reads a file through the worker', async () => {
    const file = new Blob(['x']);
    const image = renderMatrix(encoder.encode('file', 'M'));
    const { client } = setUp(new Map([[file, image]]));

    expect(await client.read(file)).toMatchObject({
      codes: [{ text: 'file' }],
      width: image.width,
    });
  });

  it('turns an error answer into a QrError', async () => {
    const { client } = setUp();

    await expect(client.read(new Blob(['nope']))).rejects.toMatchObject({
      code: 'image-unreadable',
    });
  });

  it('stops a worker that takes more than 10 s, and starts a new one next time (E14)', async () => {
    vi.useFakeTimers();
    const { client, ports, control } = setUp();
    control.stuck = true;
    const stuck = client.decode(BLANK);
    const outcome = expect(stuck).rejects.toMatchObject({ code: 'decode-timeout' });

    await vi.advanceTimersByTimeAsync(9_999);
    expect(ports[0]?.terminated).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    await outcome;
    expect(ports[0]?.terminated).toBe(true);
    control.stuck = false;
    vi.useRealTimers();
    expect(await client.decode(renderMatrix(encoder.encode('again', 'M')))).toEqual(['again']);
    expect(ports).toHaveLength(2);
  });

  it('fails waiting requests when the worker crashes', async () => {
    const { client, ports, control } = setUp();
    control.stuck = true;
    const pending = client.decode(BLANK);

    ports[0]?.crash();

    await expect(pending).rejects.toBeInstanceOf(QrError);
  });

  it('fails waiting requests and stops the worker when disposed', async () => {
    const { client, ports, control } = setUp();
    control.stuck = true;
    const pending = client.decode(BLANK);

    client.dispose();

    await expect(pending).rejects.toBeInstanceOf(QrError);
    expect(ports[0]?.terminated).toBe(true);
  });

  it('ignores an answer to a request it no longer waits for', async () => {
    const { client } = setUp();
    client.dispose();

    expect(await client.decode(renderMatrix(encoder.encode('late', 'M')))).toEqual(['late']);
  });

  it('stops reading an image as soon as another one comes, in a fresh worker (A15)', async () => {
    const first = new Blob(['first']);
    const second = new Blob(['second']);
    const image = renderMatrix(encoder.encode('second', 'M'));
    const { client, ports, control } = setUp(new Map([[second, image]]));
    control.stuck = true;
    const reading = client.read(first);
    const outcome = expect(reading).rejects.toBeInstanceOf(QrError);
    control.stuck = false;

    const result = await client.read(second);

    await outcome;
    expect(result.codes).toMatchObject([{ text: 'second' }]);
    expect(ports[0]?.terminated).toBe(true);
    expect(ports).toHaveLength(2);
  });

  it('fails only the request that ran out of time; the others go on in a fresh worker', async () => {
    vi.useFakeTimers();
    const { client, ports, control } = setUp();
    control.stuck = true;
    const stuck = client.decode(BLANK);
    const timedOut = expect(stuck).rejects.toMatchObject({ code: 'decode-timeout' });
    await vi.advanceTimersByTimeAsync(5_000);
    const other = client.decode(renderMatrix(encoder.encode('still here', 'M')));
    control.stuck = false;

    await vi.advanceTimersByTimeAsync(5_000);

    await timedOut;
    vi.useRealTimers();
    expect(await other).toEqual(['still here']);
    expect(ports).toHaveLength(2);
  });

  it('starts the time limit when the worker starts the request, not while it waits', async () => {
    vi.useFakeTimers();
    const { client, ports, control } = setUp();
    control.busy = true;
    const waiting = client.decode(renderMatrix(encoder.encode('my turn', 'M')));
    await vi.advanceTimersByTimeAsync(15_000);

    ports[0]?.release();
    vi.useRealTimers();

    expect(await waiting).toEqual(['my turn']);
  });
});
