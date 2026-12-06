import type { PDFRawStream } from '@cantoo/pdf-lib';
import { PDFDocument, PDFName, type PDFContext } from '@cantoo/pdf-lib';

import type { Matrix } from '../content/Geometry';
import { decodedBytes } from '../pdfObjects';
import { ImageAreaEraser, ImageEraseError, pixelArea, type JpegCodec } from './ImageAreaEraser';

/** A 4 × 4 image drawn on 0–100 × 0–100. */
const PLACEMENT: Matrix = [100, 0, 0, 100, 0, 0];
const TOP_LEFT = { x0: 0, y0: 50, x1: 50, y1: 100 };

async function contextOf(): Promise<PDFContext> {
  return (await PDFDocument.create()).context;
}

function image(
  context: PDFContext,
  colourSpace: unknown,
  channels: number,
  extra: Record<string, unknown> = {},
): PDFRawStream {
  const pixels = new Uint8Array(16 * channels).fill(200);
  const stream = context.flateStream(pixels, {
    Type: 'XObject',
    Subtype: 'Image',
    Width: 4,
    Height: 4,
    BitsPerComponent: 8,
    ColorSpace: colourSpace,
    ...extra,
  } as never);
  return stream;
}

describe('pixelArea', () => {
  it('maps a page zone to image rows counted from the top', () => {
    expect(pixelArea(TOP_LEFT, PLACEMENT, 4, 4)).toEqual({ left: 0, top: 0, right: 2, bottom: 2 });
  });

  it('clamps a zone larger than the image', () => {
    expect(pixelArea({ x0: -50, y0: -50, x1: 500, y1: 500 }, PLACEMENT, 4, 4)).toEqual({
      left: 0,
      top: 0,
      right: 4,
      bottom: 4,
    });
  });

  it('refuses a flat placement', () => {
    expect(() => pixelArea(TOP_LEFT, [0, 0, 0, 0, 0, 0], 4, 4)).toThrow(ImageEraseError);
  });
});

describe('ImageAreaEraser', () => {
  it.each([
    ['grey', 'DeviceGray', 1, [0]],
    ['RGB', 'DeviceRGB', 3, [255, 0, 0]],
    ['CMYK', 'DeviceCMYK', 4, [0, 255, 255, 0]],
  ] as const)('paints the zone of a %s image', async (_label, space, channels, painted) => {
    const context = await contextOf();
    const eraser = new ImageAreaEraser(context, undefined);
    const colour = channels === 1 ? ([0, 0, 0] as const) : ([1, 0, 0] as const);
    const result = await eraser.erase(
      image(context, space, channels),
      PLACEMENT,
      [TOP_LEFT],
      colour,
    );
    const pixels = decodedBytes(result);
    expect([...pixels.subarray(0, channels)]).toEqual(painted);
    expect([...pixels.subarray(2 * channels, 3 * channels)]).toEqual(
      new Array<number>(channels).fill(200),
    );
    expect(String(result.dict.get(PDFName.of('Subtype')))).toBe('/Image');
  });

  it('reads the channels of an ICC-based colour space', async () => {
    const context = await contextOf();
    const profile = context.register(context.stream(new Uint8Array(4), { N: 3 }));
    const result = await new ImageAreaEraser(context, undefined).erase(
      image(context, [PDFName.of('ICCBased'), profile], 3),
      PLACEMENT,
      [TOP_LEFT],
      [1, 1, 1],
    );
    expect([...decodedBytes(result).subarray(0, 3)]).toEqual([255, 255, 255]);
  });

  it.each([
    ['an indexed palette', (context: PDFContext) => image(context, [PDFName.of('Indexed')], 1)],
    [
      '1-bit pixels',
      (context: PDFContext) => image(context, 'DeviceGray', 1, { BitsPerComponent: 1 }),
    ],
    [
      'a predictor',
      (context: PDFContext) => image(context, 'DeviceGray', 1, { DecodeParms: { Predictor: 15 } }),
    ],
    [
      'a Decode array',
      (context: PDFContext) => image(context, 'DeviceGray', 1, { Decode: [1, 0] }),
    ],
    [
      'JBIG2',
      (context: PDFContext) =>
        context.stream(new Uint8Array(4), {
          Width: 4,
          Height: 4,
          ColorSpace: 'DeviceGray',
          BitsPerComponent: 1,
          Filter: 'JBIG2Decode',
        }),
    ],
    [
      'no size',
      (context: PDFContext) => context.stream(new Uint8Array(4), { ColorSpace: 'DeviceGray' }),
    ],
    [
      'short data',
      (context: PDFContext) =>
        context.flateStream(new Uint8Array(3), {
          Width: 4,
          Height: 4,
          ColorSpace: 'DeviceGray',
          BitsPerComponent: 8,
        }),
    ],
    [
      'a JPEG without codec',
      (context: PDFContext) =>
        context.stream(new Uint8Array(4), {
          Width: 4,
          Height: 4,
          ColorSpace: 'DeviceRGB',
          Filter: 'DCTDecode',
        }),
    ],
  ])('refuses %s rather than leave pixels behind', async (_label, build) => {
    const context = await contextOf();
    await expect(
      new ImageAreaEraser(context, undefined).erase(
        build(context),
        PLACEMENT,
        [TOP_LEFT],
        [1, 1, 1],
      ),
    ).rejects.toBeInstanceOf(ImageEraseError);
  });

  it('repaints a JPEG through the codec and keeps it a JPEG', async () => {
    const context = await contextOf();
    const seen: Uint8ClampedArray[] = [];
    const codec: JpegCodec = {
      decode: () =>
        Promise.resolve({ width: 4, height: 4, rgba: new Uint8ClampedArray(64).fill(200) }),
      encode: (rgba) => {
        seen.push(rgba);
        return Promise.resolve(Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]));
      },
    };
    const jpeg = context.stream(Uint8Array.from([0xff, 0xd8]), {
      Width: 4,
      Height: 4,
      ColorSpace: 'DeviceCMYK',
      BitsPerComponent: 8,
      Filter: 'DCTDecode',
      Decode: [1, 0, 1, 0, 1, 0, 1, 0],
    });
    const result = await new ImageAreaEraser(context, codec).erase(
      jpeg,
      PLACEMENT,
      [TOP_LEFT],
      [0, 0, 0],
    );
    expect([...(seen[0]?.subarray(0, 8) ?? [])]).toEqual([0, 0, 0, 255, 0, 0, 0, 255]);
    expect([...(seen[0]?.subarray(8, 12) ?? [])]).toEqual([200, 200, 200, 200]);
    expect([...result.contents]).toEqual([0xff, 0xd8, 0xff, 0xd9]);
    expect(String(result.dict.get(PDFName.of('Filter')))).toBe('/DCTDecode');
    expect(String(result.dict.get(PDFName.of('ColorSpace')))).toBe('/DeviceRGB');
    expect(result.dict.has(PDFName.of('Decode'))).toBe(false);
  });

  it('refuses a JPEG whose pixels do not match its dictionary', async () => {
    const context = await contextOf();
    const codec: JpegCodec = {
      decode: () => Promise.resolve({ width: 2, height: 2, rgba: new Uint8ClampedArray(16) }),
      encode: () => Promise.resolve(new Uint8Array()),
    };
    const jpeg = context.stream(new Uint8Array(2), {
      Width: 4,
      Height: 4,
      ColorSpace: 'DeviceRGB',
      Filter: 'DCTDecode',
    });
    await expect(
      new ImageAreaEraser(context, codec).erase(jpeg, PLACEMENT, [TOP_LEFT], [1, 1, 1]),
    ).rejects.toBeInstanceOf(ImageEraseError);
  });
});
