import {
  PDFArray,
  PDFBool,
  PDFName,
  PDFRawStream,
  PDFStream,
  type PDFContext,
} from '@cantoo/pdf-lib';

import { apply, type Matrix, type Rect } from '../content/Geometry';
import { arrayAt, decodedBytes, numberAt, resolve } from '../pdfObjects';
import type { Colour } from './EditPlan';

/** Decodes and encodes JPEG pixels; the browser does it in the worker, a fake in tests. */
export interface JpegCodec {
  decode(
    bytes: Uint8Array,
  ): Promise<{ readonly width: number; readonly height: number; readonly rgba: Uint8ClampedArray }>;
  /** `quality` from 0 to 1; the codec's own default when absent. */
  encode(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    quality?: number,
  ): Promise<Uint8Array>;
}

/** Raised when an image under a whiteout zone cannot be rewritten: the save fails safely. */
export class ImageEraseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImageEraseError';
  }
}

function inverse(matrix: Matrix): Matrix {
  const [a, b, c, d, e, f] = matrix;
  const det = a * d - b * c;
  if (Math.abs(det) < 1e-12) {
    throw new ImageEraseError('Image placed with a flat matrix');
  }
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
}

/** The pixel rectangle of an image covered by a zone of the page (clamped to the image). */
export function pixelArea(
  zone: Rect,
  placement: Matrix,
  width: number,
  height: number,
): {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
} {
  const back = inverse(placement);
  const corners = [
    apply(back, zone.x0, zone.y0),
    apply(back, zone.x1, zone.y0),
    apply(back, zone.x0, zone.y1),
    apply(back, zone.x1, zone.y1),
  ];
  const us = corners.map((corner) => corner.x);
  const vs = corners.map((corner) => corner.y);
  const clamp = (value: number, max: number): number => Math.min(max, Math.max(0, value));
  return {
    left: clamp(Math.floor(Math.min(...us) * width), width),
    right: clamp(Math.ceil(Math.max(...us) * width), width),
    // Image rows run from the top (v = 1) down.
    top: clamp(Math.floor((1 - Math.max(...vs)) * height), height),
    bottom: clamp(Math.ceil((1 - Math.min(...vs)) * height), height),
  };
}

function channels(context: PDFContext, stream: PDFStream): number | undefined {
  const space = resolve(context, stream.dict.get(PDFName.of('ColorSpace')));
  if (space instanceof PDFName) {
    return { DeviceGray: 1, DeviceRGB: 3, DeviceCMYK: 4 }[space.decodeText()];
  }
  if (space instanceof PDFArray) {
    const family = resolve(context, space.get(0));
    const profile = resolve(context, space.get(1));
    if (
      family instanceof PDFName &&
      family.decodeText() === 'ICCBased' &&
      profile instanceof PDFRawStream
    ) {
      return numberAt(context, profile.dict, 'N');
    }
  }
  return undefined;
}

function filterOf(context: PDFContext, stream: PDFStream): string[] {
  const filter = resolve(context, stream.dict.get(PDFName.of('Filter')));
  if (filter instanceof PDFName) {
    return [filter.decodeText()];
  }
  const array = arrayAt(context, stream.dict, 'Filter');
  return (array?.asArray() ?? []).map((item) => {
    const value = resolve(context, item);
    return value instanceof PDFName ? value.decodeText() : '';
  });
}

function colourValue(colour: Colour, count: number): number[] {
  const [r, g, b] = colour.map((value) => Math.round(Math.min(1, Math.max(0, value)) * 255)) as [
    number,
    number,
    number,
  ];
  if (count === 1) {
    return [Math.round(0.299 * r + 0.587 * g + 0.114 * b)];
  }
  if (count === 4) {
    const k = 255 - Math.max(r, g, b);
    const scale = 255 - k === 0 ? 0 : 255 / (255 - k);
    return [
      Math.round((255 - r - k) * scale),
      Math.round((255 - g - k) * scale),
      Math.round((255 - b - k) * scale),
      k,
    ];
  }
  return [r, g, b];
}

/**
 * Paints a zone of an image XObject with a plain colour and returns a new image stream, so
 * the pixels under a whiteout zone leave the file (spec § 4.4). Raw or Flate images with 8
 * bits per component are rewritten here; JPEG goes through the codec and stays JPEG. Any
 * other kind (JBIG2, CCITT, predictors, palettes) is refused: the save fails rather than
 * leave hidden pixels behind.
 */
export class ImageAreaEraser {
  constructor(
    private readonly context: PDFContext,
    private readonly jpeg: JpegCodec | undefined,
  ) {}

  async erase(
    stream: PDFStream,
    placement: Matrix,
    zones: readonly Rect[],
    colour: Colour,
  ): Promise<PDFRawStream> {
    const copy = await this.erasePixels(stream, placement, zones, colour);
    // The masks hold the shape of what was drawn (a signature, a stamp): erased as well.
    const context = this.context;
    const softMask = resolve(context, stream.dict.get(PDFName.of('SMask')));
    if (softMask instanceof PDFStream) {
      if (filterOf(context, softMask).includes('DCTDecode')) {
        throw new ImageEraseError('JPEG soft mask');
      }
      const erased = await this.erasePixels(softMask, placement, zones, [1, 1, 1]);
      copy.dict.set(PDFName.of('SMask'), context.register(erased));
    }
    const mask = resolve(context, stream.dict.get(PDFName.of('Mask')));
    if (mask instanceof PDFStream) {
      copy.dict.set(
        PDFName.of('Mask'),
        context.register(this.eraseStencil(mask, placement, zones)),
      );
    }
    copy.dict.delete(PDFName.of('Alternates'));
    return copy;
  }

  /** A 1-bit stencil mask with the zone cleared (painted), Flate or uncompressed only. */
  private eraseStencil(stream: PDFStream, placement: Matrix, zones: readonly Rect[]): PDFRawStream {
    const context = this.context;
    const width = numberAt(context, stream.dict, 'Width') ?? 0;
    const height = numberAt(context, stream.dict, 'Height') ?? 0;
    const stencil = resolve(context, stream.dict.get(PDFName.of('ImageMask')));
    const filters = filterOf(context, stream);
    if (
      !(stencil instanceof PDFBool && stencil.asBoolean()) ||
      width <= 0 ||
      height <= 0 ||
      width * height > 50_000_000 ||
      filters.some((filter) => filter !== 'FlateDecode') ||
      stream.dict.has(PDFName.of('DecodeParms'))
    ) {
      throw new ImageEraseError('Unsupported image mask');
    }
    const rowBytes = Math.ceil(width / 8);
    const bits = decodedBytes(stream).slice();
    if (bits.length < rowBytes * height) {
      throw new ImageEraseError('Image mask data too short');
    }
    for (const zone of zones) {
      const area = pixelArea(zone, placement, width, height);
      for (let row = area.top; row < area.bottom; row += 1) {
        for (let column = area.left; column < area.right; column += 1) {
          const at = row * rowBytes + (column >> 3);
          bits[at] = (bits[at] ?? 0) & ~(0x80 >> (column & 7));
        }
      }
    }
    return this.copyWith(stream, bits, 'FlateDecode');
  }

  private async erasePixels(
    stream: PDFStream,
    placement: Matrix,
    zones: readonly Rect[],
    colour: Colour,
  ): Promise<PDFRawStream> {
    const context = this.context;
    const width = numberAt(context, stream.dict, 'Width') ?? 0;
    const height = numberAt(context, stream.dict, 'Height') ?? 0;
    const bits = numberAt(context, stream.dict, 'BitsPerComponent') ?? 8;
    const filters = filterOf(context, stream);
    if (width <= 0 || height <= 0 || width * height > 50_000_000) {
      throw new ImageEraseError('Image size out of range');
    }
    if (filters.length === 1 && filters[0] === 'DCTDecode') {
      return this.eraseJpeg(stream, placement, zones, colour, width, height);
    }
    const count = channels(context, stream);
    if (
      count === undefined ||
      bits !== 8 ||
      filters.some((filter) => filter !== 'FlateDecode') ||
      stream.dict.has(PDFName.of('DecodeParms')) ||
      stream.dict.has(PDFName.of('Decode'))
    ) {
      throw new ImageEraseError('Unsupported image encoding');
    }
    const pixels = decodedBytes(stream).slice();
    if (pixels.length < width * height * count) {
      throw new ImageEraseError('Image data too short');
    }
    const value = colourValue(colour, count);
    for (const zone of zones) {
      const area = pixelArea(zone, placement, width, height);
      for (let row = area.top; row < area.bottom; row += 1) {
        for (let column = area.left; column < area.right; column += 1) {
          pixels.set(value, (row * width + column) * count);
        }
      }
    }
    return this.copyWith(stream, pixels, 'FlateDecode');
  }

  private async eraseJpeg(
    stream: PDFStream,
    placement: Matrix,
    zones: readonly Rect[],
    colour: Colour,
    width: number,
    height: number,
  ): Promise<PDFRawStream> {
    if (this.jpeg === undefined || !(stream instanceof PDFRawStream)) {
      throw new ImageEraseError('No JPEG codec');
    }
    const decoded = await this.jpeg.decode(stream.contents);
    if (decoded.width !== width || decoded.height !== height) {
      throw new ImageEraseError('JPEG size differs from the dictionary');
    }
    const rgba = new Uint8ClampedArray(decoded.rgba);
    const [r, g, b] = colourValue(colour, 3) as [number, number, number];
    for (const zone of zones) {
      const area = pixelArea(zone, placement, width, height);
      for (let row = area.top; row < area.bottom; row += 1) {
        for (let column = area.left; column < area.right; column += 1) {
          rgba.set([r, g, b, 255], (row * width + column) * 4);
        }
      }
    }
    const encoded = await this.jpeg.encode(rgba, width, height);
    const copy = this.copyWith(stream, encoded, 'DCTDecode');
    copy.dict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
    // The codec gives RGB back: a Decode array written for CMYK would invert it.
    copy.dict.delete(PDFName.of('Decode'));
    return copy;
  }

  private copyWith(
    stream: PDFStream,
    data: Uint8Array,
    filter: 'FlateDecode' | 'DCTDecode',
  ): PDFRawStream {
    const dict = stream.dict.clone(this.context);
    dict.delete(PDFName.of('Filter'));
    dict.delete(PDFName.of('DecodeParms'));
    dict.delete(PDFName.of('Length'));
    if (filter === 'DCTDecode') {
      dict.set(PDFName.of('Filter'), PDFName.of('DCTDecode'));
      return PDFRawStream.of(dict, data);
    }
    const flate = this.context.flateStream(data, {});
    for (const [key, value] of dict.entries()) {
      flate.dict.set(key, value);
    }
    return flate;
  }
}
