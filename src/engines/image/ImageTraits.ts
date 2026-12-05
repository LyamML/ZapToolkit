import { ExifOrientation } from './ExifOrientation';
import type { SourceFormat } from './ImageInspector';

/** What the original says about itself, beyond its pixels. */
export interface ImageTraits {
  /** EXIF orientation (1: upright); `undefined` when it could not be told. */
  readonly orientation: number | undefined;
  /** An animated GIF, PNG (APNG) or WebP: only its first frame is written (spec A7). */
  readonly animated: boolean;
}

const ascii = (bytes: Uint8Array, start: number, end: number): string =>
  String.fromCharCode(...bytes.subarray(start, end));

/** An APNG has an `acTL` chunk; any `eXIf` chunk may hold an orientation. */
function pngTraits(png: Uint8Array): ImageTraits {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let orientation: number | undefined = 1;
  let animated = false;
  for (let offset = 8; offset + 12 <= png.length;) {
    const length = view.getUint32(offset);
    const type = ascii(png, offset + 4, offset + 8);
    const end = offset + 12 + length;
    if (end > png.length) {
      return { orientation: undefined, animated };
    }
    if (type === 'acTL') {
      animated = true;
    } else if (type === 'eXIf') {
      orientation = ExifOrientation.fromExif(png.subarray(offset + 8, offset + 8 + length));
    } else if (type === 'IEND') {
      return { orientation, animated };
    }
    offset = end;
  }
  // Cut before its end: an `eXIf` chunk may come after the image data.
  return { orientation: undefined, animated };
}

/** VP8X flag of an animated WebP. */
const VP8X_ANIMATION = 0x02;

/** An animated WebP has the animation flag or an `ANIM` chunk; an `EXIF` chunk may rotate it. */
function webpTraits(webp: Uint8Array): ImageTraits {
  const view = new DataView(webp.buffer, webp.byteOffset, webp.byteLength);
  let orientation: number | undefined = 1;
  let animated = false;
  for (let offset = 12; offset + 8 <= webp.length;) {
    const size = view.getUint32(offset + 4, true);
    const type = ascii(webp, offset, offset + 4);
    const end = offset + 8 + size + (size % 2);
    if (offset + 8 + size > webp.length) {
      return { orientation: undefined, animated };
    }
    if (type === 'VP8X' && ((webp[offset + 8] ?? 0) & VP8X_ANIMATION) !== 0) {
      animated = true;
    } else if (type === 'ANIM' || type === 'ANMF') {
      animated = true;
    } else if (type === 'EXIF') {
      orientation = ExifOrientation.fromExif(webp.subarray(offset + 8, offset + 8 + size));
    }
    offset = end;
  }
  return { orientation, animated };
}

/** Skips the data sub-blocks that follow a GIF extension or image; the offset after them. */
function skipSubBlocks(gif: Uint8Array, from: number): number | undefined {
  let offset = from;
  while (offset < gif.length) {
    const size = gif[offset] ?? 0;
    offset += 1 + size;
    if (size === 0) {
      return offset;
    }
  }
  return undefined;
}

/** A GIF is animated when it holds more than one image descriptor. */
function gifAnimated(gif: Uint8Array): boolean {
  const flags = gif[10] ?? 0;
  let offset = 13 + ((flags & 0x80) !== 0 ? 3 * 2 ** ((flags & 0x07) + 1) : 0);
  let images = 0;
  while (offset < gif.length) {
    const block = gif[offset];
    if (block === 0x2c) {
      images += 1;
      if (images > 1) {
        return true;
      }
      const local = gif[offset + 9] ?? 0;
      offset += 10 + ((local & 0x80) !== 0 ? 3 * 2 ** ((local & 0x07) + 1) : 0) + 1;
    } else if (block === 0x21) {
      offset += 2;
    } else {
      return false; // The trailer, or something broken.
    }
    const next = skipSubBlocks(gif, offset);
    if (next === undefined) {
      return false;
    }
    offset = next;
  }
  return false;
}

/**
 * Reads the orientation and the animation of an original (spec A3 and A7): the original is
 * kept only when it is upright for sure and still, because removing its metadata would turn a
 * sideways photo, and keeping it would keep every frame of an animation.
 */
export const ImageTraitsReader = {
  /** `bytes`: the whole file, or for a JPEG at least its head up to the image data. */
  read(bytes: Uint8Array, format: SourceFormat): ImageTraits {
    switch (format) {
      case 'jpeg':
        return { orientation: ExifOrientation.read(bytes), animated: false };
      case 'png':
        return pngTraits(bytes);
      case 'webp':
        return webpTraits(bytes);
      case 'gif':
        return { orientation: 1, animated: gifAnimated(bytes) };
      default:
        return { orientation: 1, animated: false };
    }
  },
};
