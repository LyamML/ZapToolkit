import { zlibSync } from 'fflate';

import type { Rect } from '../content/Geometry';
import type { JpegCodec } from '../edit/ImageAreaEraser';
import { zonesAreBlack, type PageRaster } from './PageRaster';

/** Quality of a page kept as JPEG (D-059). */
export const JPEG_QUALITY = 0.9;
/** JPEG wins when the lossless page weighs more than this many times its JPEG (D-059). */
export const JPEG_RATIO = 3;

/** A page image ready to go into the PDF as an image XObject. */
export interface PageImage {
  readonly width: number;
  readonly height: number;
  readonly filter: 'FlateDecode' | 'DCTDecode';
  readonly colorSpace: 'DeviceGray' | 'DeviceRGB';
  readonly bytes: Uint8Array;
}

/** Whether every pixel is a shade of grey: the page is then kept on one channel. */
function isGrey(rgba: Uint8ClampedArray): boolean {
  for (let at = 0; at < rgba.length; at += 4) {
    if (rgba[at] !== rgba[at + 1] || rgba[at] !== rgba[at + 2]) {
      return false;
    }
  }
  return true;
}

/** The pixels without their alpha, laid on white (a drawn page has no transparency left). */
export function samplesOf(rgba: Uint8ClampedArray, grey: boolean): Uint8Array {
  const channels = grey ? 1 : 3;
  const out = new Uint8Array((rgba.length / 4) * channels);
  for (let pixel = 0, at = 0; at < rgba.length; pixel += 1, at += 4) {
    const alpha = (rgba[at + 3] ?? 255) / 255;
    for (let channel = 0; channel < channels; channel += 1) {
      const value = rgba[at + channel] ?? 255;
      out[pixel * channels + channel] = Math.round(value * alpha + 255 * (1 - alpha));
    }
  }
  return out;
}

/** The JPEG, decoded again, still has the size of the page and black zones. */
async function jpegKeepsZones(
  jpeg: JpegCodec,
  bytes: Uint8Array,
  raster: PageRaster,
  zones: readonly Rect[],
): Promise<boolean> {
  try {
    const decoded = await jpeg.decode(bytes);
    return (
      decoded.width === raster.width &&
      decoded.height === raster.height &&
      zonesAreBlack(raster, decoded.rgba, 4, zones)
    );
  } catch {
    return false;
  }
}

/**
 * Encodes a drawn page whose zones are already burnt in (D-059): lossless (Flate, as PNG
 * does) by default, on one channel when the page is grey; JPEG at quality 90 when the lossless
 * image weighs more than three times the JPEG (photos, scans) and the JPEG, decoded again,
 * still has every zone black: the verification of the file would refuse it otherwise.
 */
export async function encodePage(
  raster: PageRaster,
  zones: readonly Rect[],
  jpeg?: JpegCodec,
): Promise<PageImage> {
  const grey = isGrey(raster.rgba);
  const lossless: PageImage = {
    width: raster.width,
    height: raster.height,
    filter: 'FlateDecode',
    colorSpace: grey ? 'DeviceGray' : 'DeviceRGB',
    bytes: zlibSync(samplesOf(raster.rgba, grey), { level: 6 }),
  };
  if (jpeg === undefined) {
    return lossless;
  }
  const lossy = await jpeg.encode(raster.rgba, raster.width, raster.height, JPEG_QUALITY);
  if (
    lossless.bytes.length <= JPEG_RATIO * lossy.length ||
    !(await jpegKeepsZones(jpeg, lossy, raster, zones))
  ) {
    return lossless;
  }
  return { ...lossless, filter: 'DCTDecode', colorSpace: 'DeviceRGB', bytes: lossy };
}
