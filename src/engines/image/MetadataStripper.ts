import { ImageError } from './ImageError';
import type { ImageFormat } from './ImageSignature';

/** Formats whose metadata Zap removes without re-encoding the picture. */
export type StrippableFormat = 'jpeg' | 'png' | 'webp';

const ascii = (bytes: Uint8Array): string => String.fromCharCode(...bytes);

/** JPEG application segments kept: JFIF (APP0), the ICC profile (APP2), Adobe colours (APP14). */
function keepsJpegSegment(marker: number, body: Uint8Array): boolean {
  if (marker === 0xfe) {
    return false; // A comment.
  }
  if (marker < 0xe0 || marker > 0xef) {
    return true; // Tables and frame: the picture itself.
  }
  if (marker === 0xe0) {
    return ascii(body.subarray(0, 5)) === 'JFIF\0';
  }
  if (marker === 0xe2) {
    return ascii(body.subarray(0, 12)) === 'ICC_PROFILE\0';
  }
  return marker === 0xee;
}

/** Where the entropy-coded data ends: the first EOI marker (0xFF in the data is stuffed). */
function endOfImage(jpeg: Uint8Array, from: number): number {
  for (let offset = from; offset + 1 < jpeg.length; offset += 1) {
    if (jpeg[offset] === 0xff && jpeg[offset + 1] === 0xd9) {
      return offset + 2;
    }
  }
  return jpeg.length;
}

function stripJpeg(jpeg: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [jpeg.subarray(0, 2)];
  let offset = 2;
  while (offset + 4 <= jpeg.length) {
    if (jpeg[offset] !== 0xff) {
      throw new ImageError('unreadable', 'Broken JPEG segment');
    }
    const marker = jpeg[offset + 1] ?? 0;
    if (marker === 0xda) {
      // From the first scan to the end of the image, everything is picture; what follows the
      // end (a second picture of the MPF format, with its own EXIF) is left out.
      parts.push(jpeg.subarray(offset, endOfImage(jpeg, offset + 2)));
      return concat(parts);
    }
    const length = ((jpeg[offset + 2] ?? 0) << 8) | (jpeg[offset + 3] ?? 0);
    const end = offset + 2 + length;
    if (length < 2 || end > jpeg.length) {
      throw new ImageError('unreadable', 'Broken JPEG segment');
    }
    if (keepsJpegSegment(marker, jpeg.subarray(offset + 4, end))) {
      parts.push(jpeg.subarray(offset, end));
    }
    offset = end;
  }
  throw new ImageError('unreadable', 'JPEG without image data');
}

/**
 * PNG chunks kept: the picture and how to show its colours. Everything else goes, known or not
 * (EXIF, texts, date, C2PA `caBX`, animation frames…): a whitelist leaves nothing new behind.
 */
const PNG_KEPT = new Set([
  'IHDR',
  'PLTE',
  'IDAT',
  'IEND',
  'tRNS',
  'cHRM',
  'gAMA',
  'iCCP',
  'sBIT',
  'sRGB',
  'cICP',
  'cLLI',
  'mDCV',
  'pHYs',
]);

function stripPng(png: Uint8Array): Uint8Array {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const parts: Uint8Array[] = [png.subarray(0, 8)];
  for (let offset = 8; offset + 12 <= png.length;) {
    const end = offset + 12 + view.getUint32(offset);
    const type = ascii(png.subarray(offset + 4, offset + 8));
    if (end > png.length) {
      break;
    }
    if (PNG_KEPT.has(type)) {
      parts.push(png.subarray(offset, end)); // CRCs cover each chunk alone: they stay right.
    }
    if (type === 'IEND') {
      return concat(parts);
    }
    offset = end;
  }
  throw new ImageError('unreadable', 'PNG without its end');
}

/** WebP chunks kept: the picture, its transparency and its colour profile (whitelist). */
const WEBP_KEPT = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ICCP']);
/** Flags of the VP8X chunk that announce EXIF and XMP chunks. */
const VP8X_EXIF = 0x08;
const VP8X_XMP = 0x04;

function stripWebp(webp: Uint8Array): Uint8Array {
  const view = new DataView(webp.buffer, webp.byteOffset, webp.byteLength);
  const riffEnd = Math.min(webp.length, 8 + view.getUint32(4, true));
  const chunks: Uint8Array[] = [];
  for (let offset = 12; offset + 8 <= riffEnd;) {
    const size = view.getUint32(offset + 4, true);
    const end = offset + 8 + size + (size % 2);
    if (end > riffEnd + 1) {
      throw new ImageError('unreadable', 'Broken WebP chunk');
    }
    const type = ascii(webp.subarray(offset, offset + 4));
    if (WEBP_KEPT.has(type)) {
      const chunk = webp.slice(offset, Math.min(end, webp.length));
      if (type === 'VP8X') {
        chunk[8] = (chunk[8] ?? 0) & ~(VP8X_EXIF | VP8X_XMP);
      }
      chunks.push(chunk);
    }
    offset = end;
  }
  const body = concat([webp.subarray(8, 12), ...chunks]);
  const header = webp.slice(0, 8);
  new DataView(header.buffer).setUint32(4, body.length, true);
  return concat([header, body]);
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const result = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

/**
 * Removes the metadata of a file without touching its picture (spec A3): the GPS position,
 * camera, date and author go; the colour profile stays. Used when the original is kept because
 * re-encoding would have made it heavier.
 */
export const MetadataStripper = {
  canStrip(format: ImageFormat): format is StrippableFormat {
    return format === 'jpeg' || format === 'png' || format === 'webp';
  },

  /** @throws ImageError `unreadable` when the structure of the file is broken. */
  strip(bytes: Uint8Array, format: StrippableFormat): Uint8Array {
    switch (format) {
      case 'jpeg':
        return stripJpeg(bytes);
      case 'png':
        return stripPng(bytes);
      case 'webp':
        return stripWebp(bytes);
    }
  },
};
