import { unzlibSync } from 'fflate';

import type { JpegCodec } from '../edit/ImageAreaEraser';
import { encodePage, JPEG_QUALITY, samplesOf } from './PageImage';
import { paintZones, type PageRaster } from './PageRaster';

function raster(
  width: number,
  height: number,
  fill: (x: number, y: number) => number[],
): PageRaster {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      rgba.set(fill(x, y), (y * width + x) * 4);
    }
  }
  return { width, height, rgba, transform: [1, 0, 0, -1, 0, height], dpi: 72 };
}

/** Random colours: compress badly, as a photo does. */
function noisy(width: number, height: number): PageRaster {
  let seed = 7;
  const next = (): number => {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
    return seed % 256;
  };
  return raster(width, height, () => [next(), next(), next(), 255]);
}

/** A fake codec: the "JPEG" is a few bytes, decoded to what `decoded` says. */
function codec(decoded: (rgba: Uint8ClampedArray) => Uint8ClampedArray): JpegCodec & {
  qualities: (number | undefined)[];
} {
  const qualities: (number | undefined)[] = [];
  let last: Uint8ClampedArray = new Uint8ClampedArray(0);
  let size = { width: 0, height: 0 };
  return {
    qualities,
    encode(rgba, width, height, quality) {
      qualities.push(quality);
      last = decoded(rgba);
      size = { width, height };
      return Promise.resolve(Uint8Array.of(0xff, 0xd8, 0xff, 0xd9));
    },
    decode() {
      return Promise.resolve({ ...size, rgba: last });
    },
  };
}

const zone = { x0: 2, y0: 2, x1: 6, y1: 6 };

describe('PageImage', () => {
  it('keeps a grey page on one channel, compressed without loss', async () => {
    const page = raster(8, 8, (x) => (x < 4 ? [0, 0, 0, 255] : [255, 255, 255, 255]));
    const image = await encodePage(page, []);
    expect(image).toMatchObject({
      width: 8,
      height: 8,
      filter: 'FlateDecode',
      colorSpace: 'DeviceGray',
    });
    const samples = unzlibSync(image.bytes);
    expect(samples).toHaveLength(64);
    expect([samples[0], samples[7]]).toEqual([0, 255]);
  });

  it('keeps a coloured page on three channels', async () => {
    const image = await encodePage(
      raster(2, 2, () => [200, 10, 10, 255]),
      [],
    );
    expect(image.colorSpace).toBe('DeviceRGB');
    expect(Array.from(unzlibSync(image.bytes).slice(0, 3))).toEqual([200, 10, 10]);
  });

  it('lays transparent pixels on white', () => {
    const rgba = Uint8ClampedArray.of(0, 0, 0, 0, 0, 0, 0, 128);
    expect(Array.from(samplesOf(rgba, true))).toEqual([255, 127]);
  });

  it('takes the JPEG at quality 90 when it is much lighter and the zones stay black', async () => {
    const page = noisy(64, 64);
    paintZones(page, [zone]);
    const jpeg = codec((rgba) => rgba.slice());
    const image = await encodePage(page, [zone], jpeg);
    expect(image).toMatchObject({ filter: 'DCTDecode', colorSpace: 'DeviceRGB' });
    expect(jpeg.qualities).toEqual([JPEG_QUALITY]);
  });

  it('keeps the lossless image when the JPEG greys a zone', async () => {
    const page = noisy(64, 64);
    paintZones(page, [zone]);
    const jpeg = codec((rgba) => rgba.slice().fill(40));
    expect((await encodePage(page, [zone], jpeg)).filter).toBe('FlateDecode');
  });

  it('keeps the lossless image when the JPEG comes back at another size', async () => {
    const page = noisy(64, 64);
    const jpeg: JpegCodec = {
      encode: () => Promise.resolve(Uint8Array.of(1)),
      decode: () => Promise.resolve({ width: 1, height: 1, rgba: new Uint8ClampedArray(4) }),
    };
    expect((await encodePage(page, [], jpeg)).filter).toBe('FlateDecode');
  });

  it('keeps the lossless image when the JPEG is not three times lighter', async () => {
    const page = raster(64, 64, () => [255, 255, 255, 255]);
    const jpeg: JpegCodec = {
      encode: () => Promise.resolve(new Uint8Array(10_000)),
      decode: () => Promise.reject(new Error('not called')),
    };
    expect((await encodePage(page, [], jpeg)).filter).toBe('FlateDecode');
  });

  it('keeps the lossless image when the JPEG cannot be decoded again', async () => {
    const jpeg: JpegCodec = {
      encode: () => Promise.resolve(Uint8Array.of(1)),
      decode: () => Promise.reject(new Error('broken')),
    };
    expect((await encodePage(noisy(32, 32), [], jpeg)).filter).toBe('FlateDecode');
  });
});
