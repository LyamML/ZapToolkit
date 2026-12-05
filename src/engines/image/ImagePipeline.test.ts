import type { OutputFormat } from './EncodeSettings';
import { EncoderRouter, type PixelEncoder } from './EncoderRouter';
import {
  concat,
  contains,
  exifTiff,
  forgedGif,
  forgedJpeg,
  forgedPng,
  forgedWebp,
  jpegMarkers,
  jpegSegment,
  pngWith,
  webpWith,
} from './forgedFiles';
import { ImageLimits } from './ImageLimits';
import { ImagePipeline, type ImageRenderer, type PipelineJob } from './ImagePipeline';
import type { ByteSource } from './ImageSignature';
import type { DrawPlan } from './ResizePlan';

/** What the fake renderer drew: the plan and background, to check them. */
interface Drawn {
  readonly plan: DrawPlan;
  readonly background: string | undefined;
}

const AVIF = concat([0, 0, 0, 16], new TextEncoder().encode('ftypavif'), [0, 0, 0, 0]);

/** Bytes of each format, padded to `size` so a test can make a result light or heavy. */
function written(format: OutputFormat, size: number): Uint8Array {
  const file = {
    jpeg: forgedJpeg({ metadata: false }),
    png: forgedPng([]),
    webp: forgedWebp(false),
    avif: AVIF,
  }[format];
  return concat(file, new Uint8Array(Math.max(0, size - file.length)));
}

function setup(options: { size?: number; decodeFails?: boolean; renderFails?: boolean } = {}) {
  const drawn: Drawn[] = [];
  const released: Drawn[] = [];
  let closed = 0;
  const renderer: ImageRenderer<string, Drawn> = {
    decode: (source) =>
      options.decodeFails
        ? Promise.reject(new Error(`cannot decode ${source}`))
        : Promise.resolve({
            width: 4000,
            height: 3000,
            close: () => {
              closed += 1;
            },
          }),
    render: (_, plan, background) => {
      if (options.renderFails) {
        return Promise.reject(new Error('out of memory'));
      }
      const item = { plan, background };
      drawn.push(item);
      return Promise.resolve(item);
    },
    release: (item) => {
      released.push(item);
    },
  };
  const size = options.size ?? 500;
  const encode = vi.fn((format: OutputFormat) => Promise.resolve(written(format, size)));
  const native = (format: OutputFormat): PixelEncoder<Drawn> => ({
    format,
    encode: () => encode(format),
  });
  const avifFactory = vi.fn(() => Promise.resolve(native('avif')));
  const router = new EncoderRouter<Drawn>({
    native: new Set<OutputFormat>(['jpeg', 'png', 'webp']),
    nativeEncoder: native,
    wasm: { avif: avifFactory },
    wasmAvailable: true,
  });
  const pipeline = new ImagePipeline(renderer, router, ImageLimits.standard());
  return { pipeline, drawn, released, encode, avifFactory, closedCount: () => closed };
}

function original(bytes: Uint8Array): ByteSource {
  return {
    size: bytes.length,
    slice: (start, end) => ({ arrayBuffer: () => Promise.resolve(bytes.slice(start, end).buffer) }),
  };
}

const job: PipelineJob<string> = {
  source: 'photo',
  sourceFormat: 'jpeg',
  original: original(forgedJpeg({ metadata: true })),
  output: 'webp',
  quality: 80,
  size: { kind: 'longest', side: 1920 },
  background: '#FFFFFF',
  enlarge: false,
};

describe('ImagePipeline', () => {
  it('decodes, sizes, draws and encodes an image, freeing what it drew', async () => {
    const { pipeline, drawn, released, closedCount } = setup();

    const result = await pipeline.process(job);

    expect(result).toMatchObject({
      format: 'webp',
      width: 1920,
      height: 1440,
      sourceWidth: 4000,
      sourceHeight: 3000,
      kept: false,
      heavier: false,
    });
    expect(drawn[0]?.background).toBeUndefined();
    expect(released).toEqual(drawn);
    expect(closedCount()).toBe(1);
  });

  it('draws on the background colour for a JPEG (A2)', async () => {
    const { pipeline, drawn } = setup();

    await pipeline.process({ ...job, sourceFormat: 'png', output: 'jpeg', background: '#1C1A14' });

    expect(drawn[0]?.background).toBe('#1C1A14');
  });

  it('keeps the original cleaned of its metadata when re-encoding adds weight (A3)', async () => {
    const photo = forgedJpeg({ metadata: true });
    const { pipeline } = setup({ size: 10_000 });

    const result = await pipeline.process({
      ...job,
      original: original(photo),
      output: 'jpeg',
      size: { kind: 'original' },
    });

    expect(result.kept).toBe(true);
    expect(jpegMarkers(result.bytes)).toEqual([0xe0, 0xe2, 0xee, 0xc0, 0xc4, 0xda]);
    expect(contains(result.bytes, 'Exif')).toBe(false);
  });

  it('gives a heavier result when the format changes, and says so', async () => {
    const { pipeline } = setup({ size: 10_000 });

    expect(await pipeline.process({ ...job, size: { kind: 'original' } })).toMatchObject({
      kept: false,
      heavier: true,
    });
  });

  it('re-encodes a sideways photo even when heavier, so it stays upright', async () => {
    const { pipeline } = setup({ size: 10_000 });

    const result = await pipeline.process({
      ...job,
      original: original(forgedJpeg({ orientation: 6 })),
      output: 'jpeg',
      size: { kind: 'original' },
    });

    expect(result.kept).toBe(false);
  });

  it('re-encodes a PNG or WebP whose EXIF turns it sideways, or a JPEG cut before its data', async () => {
    const { pipeline } = setup({ size: 10_000 });
    const same = { ...job, size: { kind: 'original' } } as const;

    const png = await pipeline.process({
      ...same,
      sourceFormat: 'png',
      output: 'png',
      original: original(pngWith([['eXIf', exifTiff(6)]])),
    });
    const webp = await pipeline.process({
      ...same,
      sourceFormat: 'webp',
      output: 'webp',
      original: original(
        webpWith([
          ['VP8L', [0x2f, 1]],
          ['EXIF', exifTiff(8)],
        ]),
      ),
    });
    const cut = await pipeline.process({
      ...same,
      output: 'jpeg',
      original: original(forgedJpeg().subarray(0, 40)),
    });

    expect([png.kept, webp.kept, cut.kept]).toEqual([false, false, false]);
  });

  it('never keeps an animated original, and says only its first frame was written (A7)', async () => {
    const { pipeline } = setup({ size: 10_000 });
    const same = { ...job, size: { kind: 'original' } } as const;

    const gif = await pipeline.process({
      ...same,
      sourceFormat: 'gif',
      output: 'png',
      original: original(forgedGif(3)),
    });
    const apng = await pipeline.process({
      ...same,
      sourceFormat: 'png',
      output: 'png',
      original: original(pngWith([['acTL', [0, 0, 0, 2, 0, 0, 0, 0]]])),
    });

    expect(gif).toMatchObject({ kept: false, animated: true });
    expect(apng).toMatchObject({ kept: false, animated: true });
    const still = await pipeline.process({
      ...same,
      sourceFormat: 'gif',
      output: 'png',
      original: original(forgedGif(1)),
    });
    expect(still.animated).toBe(false);
  });

  it('gives the encoded result when the original cannot be cleaned', async () => {
    const { pipeline } = setup({ size: 10_000 });
    // Upright by its EXIF, but a broken segment follows: the stripper cannot walk it.
    const exif = jpegSegment(0xe1, [...new TextEncoder().encode('Exif\0\0'), ...exifTiff(1)]);
    const broken = concat([0xff, 0xd8], exif, [0x12, 0x34, 0x56, 0x78, 0x9a]);

    const result = await pipeline.process({
      ...job,
      output: 'jpeg',
      size: { kind: 'original' },
      original: original(broken),
    });

    expect(result).toMatchObject({ kept: false, heavier: true, format: 'jpeg' });
  });

  it('never compares pixels drawn by the page (SVG) with an original', async () => {
    const { pipeline } = setup({ size: 10_000 });

    const result = await pipeline.process({ ...job, sourceFormat: 'svg', original: undefined });

    expect(result).toMatchObject({ kept: false, heavier: false });
  });

  it('enlarges a vector drawing up to 8 192 px a side and 50 Mpx', async () => {
    const { pipeline } = setup();

    const result = await pipeline.process({
      ...job,
      size: { kind: 'percent', percent: 1000 },
      enlarge: true,
    });

    expect(result).toMatchObject({ width: 8164, height: 6123 });
    expect(result.width * result.height).toBeLessThanOrEqual(50_000_000);
  });

  it('says when the AVIF encoder downloads, the first time only (A4)', async () => {
    const { pipeline, avifFactory } = setup();
    const encoderLoading = vi.fn();

    await pipeline.process({ ...job, output: 'avif' }, { encoderLoading });
    await pipeline.process({ ...job, output: 'avif' }, { encoderLoading });

    expect(encoderLoading).toHaveBeenCalledTimes(1);
    expect(encoderLoading).toHaveBeenCalledWith('avif');
    expect(avifFactory).toHaveBeenCalledTimes(1);
    expect(pipeline.writable().has('avif')).toBe(true);
  });

  it('refuses an image the browser cannot decode (E4)', async () => {
    const { pipeline } = setup({ decodeFails: true });

    await expect(pipeline.process(job)).rejects.toMatchObject({ code: 'unreadable' });
  });

  it('fails cleanly when drawing fails, freeing the decoded image (E5)', async () => {
    const { pipeline, closedCount } = setup({ renderFails: true });

    await expect(pipeline.process(job)).rejects.toMatchObject({ code: 'encode-failed' });
    expect(closedCount()).toBe(1);
  });

  it('fails when the encoder fails, or writes another format than asked (E5)', async () => {
    const failing = setup();
    failing.encode.mockRejectedValueOnce(new Error('memory'));
    await expect(failing.pipeline.process(job)).rejects.toMatchObject({ code: 'encode-failed' });
    expect(failing.released).toHaveLength(1);

    const lying = setup();
    lying.encode.mockResolvedValueOnce(forgedPng([]));
    await expect(lying.pipeline.process(job)).rejects.toMatchObject({
      code: 'encode-failed',
      format: 'webp',
    });
  });
});
