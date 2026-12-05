import { QrError } from './QrError';
import type { QrErrorCode } from './QrError';

const MB = 1024 * 1024;

export interface QrLimitValues {
  /** Image to read. */
  readonly maxImageBytes: number;
  readonly maxImagePixels: number;
  /** Logo placed in the middle of a code. */
  readonly maxLogoBytes: number;
  readonly maxLogoSide: number;
  /** Side of an exported PNG, in pixels. */
  readonly minPngSide: number;
  readonly maxPngSide: number;
  /** Characters accepted in a text field. */
  readonly maxInputChars: number;
  /** Time allowed to read an image before the worker is stopped. */
  readonly decodeTimeoutMs: number;
}

export interface PixelSize {
  readonly width: number;
  readonly height: number;
}

/**
 * Limits of the QR tool (D-043), checked before any decoding so a crafted image
 * (a decompression bomb: tiny file, huge dimensions) cannot freeze the tab.
 */
export class QrLimits implements QrLimitValues {
  readonly maxImageBytes: number;
  readonly maxImagePixels: number;
  readonly maxLogoBytes: number;
  readonly maxLogoSide: number;
  readonly minPngSide: number;
  readonly maxPngSide: number;
  readonly maxInputChars: number;
  readonly decodeTimeoutMs: number;

  constructor(values: QrLimitValues) {
    for (const [name, value] of Object.entries(values)) {
      if (!Number.isInteger(value) || (value as number) < 1) {
        throw new RangeError(`Limit ${name} must be a whole number ≥ 1, got ${String(value)}`);
      }
    }
    ({
      maxImageBytes: this.maxImageBytes,
      maxImagePixels: this.maxImagePixels,
      maxLogoBytes: this.maxLogoBytes,
      maxLogoSide: this.maxLogoSide,
      minPngSide: this.minPngSide,
      maxPngSide: this.maxPngSide,
      maxInputChars: this.maxInputChars,
      decodeTimeoutMs: this.decodeTimeoutMs,
    } = values);
  }

  static standard(): QrLimits {
    return new QrLimits({
      maxImageBytes: 20 * MB,
      maxImagePixels: 50_000_000,
      maxLogoBytes: 2 * MB,
      maxLogoSide: 4096,
      minPngSide: 128,
      maxPngSide: 4096,
      maxInputChars: 4000,
      decodeTimeoutMs: 10_000,
    });
  }

  /** Checks an image to read, from its file size and the dimensions in its header. */
  assertImage(bytes: number, size: PixelSize, fileName?: string): void {
    if (bytes > this.maxImageBytes) {
      throw this.error('image-too-large', `Over ${String(this.maxImageBytes)} bytes`, fileName);
    }
    if (size.width * size.height > this.maxImagePixels) {
      throw this.error(
        'image-too-many-pixels',
        `Over ${String(this.maxImagePixels)} pixels`,
        fileName,
      );
    }
  }

  /** Checks a logo, from its file size and the dimensions in its header. */
  assertLogo(bytes: number, size: PixelSize, fileName?: string): void {
    if (bytes > this.maxLogoBytes) {
      throw this.error('logo-too-large', `Over ${String(this.maxLogoBytes)} bytes`, fileName);
    }
    if (Math.max(size.width, size.height) > this.maxLogoSide) {
      throw this.error(
        'logo-too-many-pixels',
        `Wider than ${String(this.maxLogoSide)} px`,
        fileName,
      );
    }
  }

  isValidPngSide(side: number): boolean {
    return Number.isInteger(side) && side >= this.minPngSide && side <= this.maxPngSide;
  }

  private error(code: QrErrorCode, message: string, fileName: string | undefined): QrError {
    return new QrError(code, message, fileName === undefined ? {} : { fileName });
  }
}
