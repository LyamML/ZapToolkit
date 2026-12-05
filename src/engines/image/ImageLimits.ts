import { ImageError } from './ImageError';
import type { ImageSize } from './ImageSignature';

const MB = 1024 * 1024;

/** Numbers of the limits, all in bytes, pixels or milliseconds. */
export interface ImageLimitValues {
  readonly maxBytes: number;
  readonly maxPixels: number;
  readonly maxOutputSide: number;
  readonly maxSvgBytes: number;
  readonly maxFiles: number;
  readonly maxTotalBytes: number;
  readonly timeoutMs: number;
}

/** What a batch takes of the files given, in their order (E9). */
export interface Admission {
  /** How many of the files given, from the first, fit in the batch. */
  readonly accepted: number;
  /** How many were left out: over 100 images or over 1 GB in all. */
  readonly leftOut: number;
}

/**
 * The limits of the image tool (D-050 § 3, spec § 3): beyond them, a modest laptop may run out
 * of memory and the tab crash. Pixels are checked on the header, before any decoding.
 */
export class ImageLimits implements ImageLimitValues {
  readonly maxBytes: number;
  readonly maxPixels: number;
  readonly maxOutputSide: number;
  readonly maxSvgBytes: number;
  readonly maxFiles: number;
  readonly maxTotalBytes: number;
  readonly timeoutMs: number;

  constructor(values: ImageLimitValues) {
    this.maxBytes = values.maxBytes;
    this.maxPixels = values.maxPixels;
    this.maxOutputSide = values.maxOutputSide;
    this.maxSvgBytes = values.maxSvgBytes;
    this.maxFiles = values.maxFiles;
    this.maxTotalBytes = values.maxTotalBytes;
    this.timeoutMs = values.timeoutMs;
  }

  /** 50 MB, 50 Mpx, 8 192 px out, 2 MB of SVG, 100 images, 1 GB in all, 30 s per image. */
  static standard(): ImageLimits {
    return new ImageLimits({
      maxBytes: 50 * MB,
      maxPixels: 50_000_000,
      maxOutputSide: 8192,
      maxSvgBytes: 2 * MB,
      maxFiles: 100,
      maxTotalBytes: 1024 * MB,
      timeoutMs: 30_000,
    });
  }

  /** @throws ImageError `too-heavy` (E2). */
  assertBytes(bytes: number, fileName: string): void {
    if (bytes > this.maxBytes) {
      throw new ImageError('too-heavy', `Over ${String(this.maxBytes)} bytes`, { fileName });
    }
  }

  /** @throws ImageError `too-many-pixels` (E3), a decompression bomb included. */
  assertPixels(size: ImageSize, fileName: string): void {
    if (size.width * size.height > this.maxPixels) {
      throw new ImageError('too-many-pixels', `Over ${String(this.maxPixels)} pixels`, {
        fileName,
      });
    }
  }

  /**
   * Which of `incoming` (their sizes in bytes) join a batch that already holds `count` files
   * weighing `bytes`: the first ones, until 100 files or 1 GB.
   */
  admit(count: number, bytes: number, incoming: readonly number[]): Admission {
    let accepted = 0;
    let total = bytes;
    for (const size of incoming) {
      if (count + accepted >= this.maxFiles || total + size > this.maxTotalBytes) {
        break;
      }
      accepted += 1;
      total += size;
    }
    return { accepted, leftOut: incoming.length - accepted };
  }
}
