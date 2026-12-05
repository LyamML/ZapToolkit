import { ZapError } from '../shared/ZapError';
import type { OutputFormat } from './EncodeSettings';

/** What can go wrong with an image (spec § 2, E1 to E14). */
export type ImageErrorCode =
  /** E1: not a JPEG, PNG, WebP, AVIF, GIF, BMP or SVG. */
  | 'not-an-image'
  /** E1: a HEIC / HEIF photo, refused by name in V1 (D-050). */
  | 'heic'
  /** E2: over 50 MB. */
  | 'too-heavy'
  /** E3: over 50 megapixels, said by the header before any decoding. */
  | 'too-many-pixels'
  /** E4: broken, or a format this browser cannot decode. */
  | 'unreadable'
  /** E5: the encoder failed, or gave something else than the format asked for. */
  | 'encode-failed'
  /** E6: over 30 s for one image. */
  | 'timeout'
  /** E7: an SVG too heavy, without `<svg>` root, with a DOCTYPE or entities. */
  | 'svg-unreadable'
  /** A14: the user cancelled the batch while this image was under way. */
  | 'cancelled'
  /** E13: the ZIP could not be built. */
  | 'zip-failed'
  /** E14: the WebAssembly encoder of a format could not be loaded. */
  | 'encoder-unavailable';

export interface ImageErrorOptions extends ErrorOptions {
  /** Name of the file the error is about, shown to the user. */
  readonly fileName?: string;
  /** The output format, for `encoder-unavailable` and `encode-failed`. */
  readonly format?: OutputFormat;
}

/** Error raised by the image engine; the interface turns its `code` into a sentence. */
export class ImageError extends ZapError {
  declare readonly code: ImageErrorCode;
  readonly fileName: string | undefined;
  readonly format: OutputFormat | undefined;

  constructor(code: ImageErrorCode, message: string, options: ImageErrorOptions = {}) {
    super(message, code, options.cause === undefined ? undefined : { cause: options.cause });
    this.fileName = options.fileName;
    this.format = options.format;
  }

  /** The same error, about the file `fileName` (the worker does not know the names). */
  named(fileName: string): ImageError {
    return new ImageError(this.code, this.message, {
      fileName,
      ...(this.format === undefined ? {} : { format: this.format }),
      cause: this,
    });
  }
}
