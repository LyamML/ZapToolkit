import { ImageSignature, JPEG_SCAN_LIMIT, type ByteSource } from './ImageSignature';
import { jpegHeader } from './testing';

function bytes(...values: number[]): Uint8Array {
  return Uint8Array.from(values);
}

function uint32be(value: number): number[] {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

function uint16le(value: number): number[] {
  return [value & 0xff, (value >>> 8) & 0xff];
}

function int32le(value: number): number[] {
  return [value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff];
}

const ascii = (text: string): number[] => Array.from(new TextEncoder().encode(text));

/** A PNG header: signature, IHDR length and type, width and height. */
function png(width: number, height: number): Uint8Array {
  return bytes(
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
    ...uint32be(13),
    ...ascii('IHDR'),
    ...uint32be(width),
    ...uint32be(height),
    8,
    6,
    0,
    0,
    0,
  );
}

/** A JPEG with an APP0 segment, then a start-of-frame segment holding the size. */
function jpeg(width: number, height: number, frame = 0xc0): Uint8Array {
  return bytes(
    0xff,
    0xd8,
    0xff,
    0xe0,
    0x00,
    0x10,
    ...ascii('JFIF'),
    0,
    1,
    1,
    0,
    0,
    1,
    0,
    1,
    0,
    0,
    0xff,
    frame,
    0x00,
    0x11,
    8,
    (height >> 8) & 0xff,
    height & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    3,
  );
}

function gif(width: number, height: number): Uint8Array {
  return bytes(...ascii('GIF89a'), ...uint16le(width), ...uint16le(height), 0, 0, 0);
}

function bmp(width: number, height: number): Uint8Array {
  const header = [...ascii('BM'), ...int32le(0), 0, 0, 0, 0, ...int32le(54), ...int32le(40)];
  return bytes(...header, ...int32le(width), ...int32le(height), 1, 0, 24, 0);
}

function riff(chunk: string, body: number[]): Uint8Array {
  return bytes(...ascii('RIFF'), ...int32le(100), ...ascii('WEBP'), ...ascii(chunk), ...body);
}

function webpLossy(width: number, height: number): Uint8Array {
  // Chunk size, frame tag (3 bytes), start code 9D 01 2A, then 14-bit width and height.
  return riff('VP8 ', [
    ...int32le(30),
    0,
    0,
    0,
    0x9d,
    0x01,
    0x2a,
    ...uint16le(width),
    ...uint16le(height),
  ]);
}

function webpLossless(width: number, height: number): Uint8Array {
  const bits = (width - 1) | ((height - 1) << 14);
  return riff('VP8L', [...int32le(30), 0x2f, ...int32le(bits)]);
}

function webpExtended(width: number, height: number): Uint8Array {
  const w = width - 1;
  const h = height - 1;
  return riff('VP8X', [
    ...int32le(10),
    0,
    0,
    0,
    0,
    w & 0xff,
    (w >> 8) & 0xff,
    (w >> 16) & 0xff,
    h & 0xff,
    (h >> 8) & 0xff,
    (h >> 16) & 0xff,
  ]);
}

describe('ImageSignature.detect', () => {
  it.each([
    ['png', png(1, 1)],
    ['jpeg', jpeg(1, 1)],
    ['gif', gif(1, 1)],
    ['bmp', bmp(1, 1)],
    ['webp', webpLossy(1, 1)],
  ] as const)('recognises a %s file by its first bytes', (format, file) => {
    expect(ImageSignature.detect(file)).toBe(format);
  });

  it.each([
    ['an empty file', bytes()],
    ['a PDF', bytes(...ascii('%PDF-1.7'))],
    ['an SVG, which may carry code', bytes(...ascii('<svg xmlns="http://www.w3.org/2000/svg">'))],
    ['a HEIC photo, refused on its own (isHeic)', bytes(0, 0, 0, 0x18, ...ascii('ftypheic'))],
    ['a truncated PNG signature', bytes(0x89, 0x50, 0x4e)],
    ['a RIFF file that is not WebP', bytes(...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WAVE'))],
  ])('refuses %s', (_, file) => {
    expect(ImageSignature.detect(file)).toBeUndefined();
  });
});

describe('ImageSignature.dimensions', () => {
  it.each([
    ['PNG', png(4000, 3000)],
    ['baseline JPEG', jpeg(4000, 3000)],
    ['progressive JPEG', jpeg(4000, 3000, 0xc2)],
    ['GIF', gif(4000, 3000)],
    ['BMP', bmp(4000, 3000)],
    ['bottom-up BMP (negative height)', bmp(4000, -3000)],
    ['lossy WebP', webpLossy(4000, 3000)],
    ['lossless WebP', webpLossless(4000, 3000)],
    ['extended WebP', webpExtended(4000, 3000)],
  ])('reads the size of a %s from its header, before any decoding', (_, file) => {
    expect(ImageSignature.dimensions(file)).toEqual({ width: 4000, height: 3000 });
  });

  it('reads the huge size announced by a decompression bomb', () => {
    expect(ImageSignature.dimensions(png(50_000, 50_000))).toEqual({
      width: 50_000,
      height: 50_000,
    });
  });

  it('skips the segments of a JPEG that do not hold the size', () => {
    // A DHT segment (C4) is not a frame, even though its marker looks like one.
    const file = jpeg(10, 20);
    const withTable = bytes(...file.slice(0, 20), 0xff, 0xc4, 0x00, 0x03, 0x00, ...file.slice(20));

    expect(ImageSignature.dimensions(withTable)).toEqual({ width: 10, height: 20 });
  });

  it.each([
    ['an unknown format', bytes(1, 2, 3)],
    ['a PNG cut before its size', png(10, 10).slice(0, 18)],
    ['a JPEG without a frame', jpeg(10, 10).slice(0, 20)],
    ['a JPEG whose segments run past the end', bytes(0xff, 0xd8, 0xff, 0xe0, 0xff, 0xff)],
    ['a JPEG with garbage between segments', bytes(0xff, 0xd8, 0x00, 0x00, 0x00, 0x00)],
    ['a WebP with an unknown chunk', riff('VP8Z', [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])],
    ['a WebP cut short', riff('VP8 ', [0, 0])],
    ['an empty GIF size', gif(0, 0)],
  ])('gives no size for %s', (_, file) => {
    expect(ImageSignature.dimensions(file)).toBeUndefined();
  });
});

/** Counts the bytes read, to show the walk does not load the whole file. */
function sourceOf(file: Uint8Array): ImageSignatureSource {
  const source = {
    size: file.length,
    read: 0,
    slice(start: number, end: number) {
      const part = file.slice(start, Math.min(end, file.length));
      source.read += part.length;
      return { arrayBuffer: () => Promise.resolve(part.buffer) };
    },
  };
  return source;
}

type ImageSignatureSource = ByteSource & { read: number };

describe('ImageSignature.inspect', () => {
  it('reads the format and size of a file', async () => {
    expect(await ImageSignature.inspect(sourceOf(png(40, 30)))).toEqual({
      format: 'png',
      size: { width: 40, height: 30 },
    });
  });

  it('finds the size of a JPEG past 64 KB of metadata, segment by segment', async () => {
    const source = sourceOf(jpegHeader(4000, 3000, 300_000));

    expect(await ImageSignature.inspect(source)).toEqual({
      format: 'jpeg',
      size: { width: 4000, height: 3000 },
    });
    expect(source.read).toBeLessThan(64 * 1024 + 100);
  });

  it('skips fill bytes between JPEG segments', async () => {
    const file = jpeg(10, 20);
    const padded = bytes(...file.slice(0, 20), 0xff, 0xff, ...file.slice(20));

    expect((await ImageSignature.inspect(sourceOf(padded))).size).toEqual({
      width: 10,
      height: 20,
    });
  });

  it('gives up on a JPEG whose frame lies past the scan limit: a JPEG, but no size', async () => {
    const source = sourceOf(jpegHeader(10, 20, JPEG_SCAN_LIMIT + 10));

    expect(await ImageSignature.inspect(source)).toEqual({ format: 'jpeg', size: undefined });
  });

  it('gives no format for what is not an image', async () => {
    expect(await ImageSignature.inspect(sourceOf(bytes(1, 2, 3)))).toEqual({
      format: undefined,
      size: undefined,
    });
  });
});

/** An ISO-BMFF box: its size, its type, its body. */
function box(type: string, body: number[]): number[] {
  return [...uint32be(8 + body.length), ...ascii(type), ...body];
}

/** The start of an AVIF or HEIC file: the `ftyp` box, then a `meta` box with `ispe` sizes. */
function isoImage(major: string, compatible: string[], sizes: [number, number][] = []): Uint8Array {
  const ispe = sizes.flatMap(([width, height]) =>
    box('ispe', [0, 0, 0, 0, ...uint32be(width), ...uint32be(height)]),
  );
  return bytes(
    ...box('ftyp', [...ascii(major), 0, 0, 0, 0, ...compatible.flatMap((brand) => ascii(brand))]),
    ...box('meta', [0, 0, 0, 0, ...box('iprp', box('ipco', ispe))]),
  );
}

describe('ImageSignature, AVIF and HEIC', () => {
  it.each([
    ['avif as the major brand', isoImage('avif', ['mif1', 'miaf'])],
    ['an AVIF sequence', isoImage('avis', ['avif'])],
    ['avif among the compatible brands', isoImage('mif1', ['avif', 'miaf'])],
  ])('recognises an AVIF with %s', (_, file) => {
    expect(ImageSignature.detect(file)).toBe('avif');
    expect(ImageSignature.isHeic(file)).toBe(false);
  });

  it.each([
    ['heic', isoImage('heic', ['mif1'])],
    ['heix', isoImage('heix', ['mif1'])],
    ['mif1 with heic', isoImage('mif1', ['heic'])],
    ['hevc', isoImage('hevc', [])],
  ])('recognises a HEIC photo (%s) so it can be refused by name', (_, file) => {
    expect(ImageSignature.detect(file)).toBeUndefined();
    expect(ImageSignature.isHeic(file)).toBe(true);
  });

  it('does not take an MP4 video for an image', () => {
    const video = isoImage('isom', ['mp41']);

    expect(ImageSignature.detect(video)).toBeUndefined();
    expect(ImageSignature.isHeic(video)).toBe(false);
  });

  it('reads the size of an AVIF from its ispe box, the largest one when there are several', () => {
    const file = isoImage(
      'avif',
      [],
      [
        [320, 240],
        [4000, 3000],
      ],
    );

    expect(ImageSignature.dimensions(file)).toEqual({ width: 4000, height: 3000 });
  });

  it('gives no size for an AVIF without an ispe box, or with a truncated one', () => {
    expect(ImageSignature.dimensions(isoImage('avif', []))).toBeUndefined();
    const cut = isoImage('avif', [], [[10, 10]]);
    expect(ImageSignature.dimensions(cut.slice(0, cut.length - 6))).toBeUndefined();
  });

  it('reads ispe only inside meta, iprp, ipco: a fake one elsewhere does not count', () => {
    const fake = box('ispe', [0, 0, 0, 0, ...uint32be(60_000), ...uint32be(60_000)]);
    const real = box('ispe', [0, 0, 0, 0, ...uint32be(640), ...uint32be(480)]);
    const file = bytes(
      ...box('ftyp', [...ascii('avif'), 0, 0, 0, 0]),
      ...box('free', fake),
      ...box('meta', [0, 0, 0, 0, ...box('iinf', fake), ...box('iprp', box('ipco', real))]),
    );

    expect(ImageSignature.dimensions(file)).toEqual({ width: 640, height: 480 });
  });

  it('gives no size when meta runs past the bytes read, or a box size lies', () => {
    const file = isoImage('avif', [], [[100, 100]]);
    const longer = file.slice();
    // The meta box claims 4 bytes more than there are.
    new DataView(longer.buffer).setUint32(16, new DataView(file.buffer).getUint32(16) + 4);

    expect(ImageSignature.dimensions(longer)).toBeUndefined();
    expect(
      ImageSignature.dimensions(bytes(...box('ftyp', [...ascii('avif'), 0, 0, 0, 0]), 0, 0, 0, 2)),
    ).toBeUndefined();
  });

  it('reads 64-bit and open-ended box sizes', () => {
    const ipco = box('ipco', box('ispe', [0, 0, 0, 0, ...uint32be(64), ...uint32be(32)]));
    const iprp = box('iprp', ipco);
    const meta = [
      ...uint32be(1),
      ...ascii('meta'),
      ...uint32be(0),
      ...uint32be(16 + 4 + iprp.length),
      0,
      0,
      0,
      0,
      ...iprp,
    ];
    const file = bytes(...box('ftyp', [...ascii('avif'), 0, 0, 0, 0]), ...meta);
    expect(ImageSignature.dimensions(file)).toEqual({ width: 64, height: 32 });

    const open = bytes(
      ...box('ftyp', [...ascii('avif'), 0, 0, 0, 0]),
      ...uint32be(0),
      ...ascii('meta'),
      0,
      0,
      0,
      0,
      ...iprp,
    );
    expect(ImageSignature.dimensions(open)).toEqual({ width: 64, height: 32 });

    const huge = bytes(
      ...box('ftyp', [...ascii('avif'), 0, 0, 0, 0]),
      ...uint32be(1),
      ...ascii('meta'),
      ...uint32be(1),
      ...uint32be(0),
    );
    expect(ImageSignature.dimensions(huge)).toBeUndefined();
  });

  it('ignores a ftyp box too short to hold brands', () => {
    expect(ImageSignature.isHeic(bytes(0, 0, 0, 8, ...ascii('ftyp')))).toBe(false);
  });
});
