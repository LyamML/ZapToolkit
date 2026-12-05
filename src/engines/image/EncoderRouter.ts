import type { OutputFormat } from './EncodeSettings';
import { ImageError } from './ImageError';

/**
 * Writes an image in one format. `I` is the image as the encoder gets it (an off-screen
 * canvas, its pixels…): the engine does not know, so it needs no browser and no library.
 */
export interface PixelEncoder<I> {
  readonly format: OutputFormat;
  /** @param quality 1 to 100, ignored by lossless formats. */
  encode(image: I, quality: number): Promise<Uint8Array>;
}

/** Loads an encoder on demand: a WebAssembly one is a few megabytes. */
export type EncoderFactory<I> = () => Promise<PixelEncoder<I>>;

export interface EncoderRouterOptions<I> {
  /** The formats the browser writes itself (probed: JPEG, PNG, WebP but on Safari). */
  readonly native: ReadonlySet<OutputFormat>;
  readonly nativeEncoder: (format: OutputFormat) => PixelEncoder<I>;
  /** The WebAssembly encoders (jSquash), loaded the first time their format is needed. */
  readonly wasm: Partial<Readonly<Record<OutputFormat, EncoderFactory<I>>>>;
  /** Whether this browser compiles WebAssembly at all. */
  readonly wasmAvailable: boolean;
}

/**
 * Picks the encoder of each format (spec § 4.2): the browser first when it writes the format,
 * otherwise jSquash (AVIF always, WebP on Safari / iOS), otherwise none. A jSquash module is
 * loaded on the first need only (A4), then kept; a failed load is remembered, not retried in a
 * loop (E14).
 */
export class EncoderRouter<I> {
  private readonly loaded = new Map<OutputFormat, Promise<PixelEncoder<I>>>();
  private readonly failed = new Set<OutputFormat>();

  constructor(private readonly options: EncoderRouterOptions<I>) {}

  /** The formats that can be written here, as far as is known now. */
  writable(): Set<OutputFormat> {
    const formats = new Set(this.options.native);
    if (this.options.wasmAvailable) {
      for (const format of Object.keys(this.options.wasm) as OutputFormat[]) {
        if (!this.failed.has(format)) {
          formats.add(format);
        }
      }
    }
    return formats;
  }

  /**
   * Whether writing this format first needs an encoder to download (A4): never when nothing
   * would download (no WebAssembly, no encoder, or a load that already failed).
   */
  needsLoading(format: OutputFormat): boolean {
    return (
      !this.options.native.has(format) &&
      this.options.wasmAvailable &&
      this.options.wasm[format] !== undefined &&
      !this.failed.has(format) &&
      !this.loaded.has(format)
    );
  }

  /** @throws ImageError `encoder-unavailable` (E14). */
  async encoderFor(format: OutputFormat): Promise<PixelEncoder<I>> {
    if (this.options.native.has(format)) {
      return this.options.nativeEncoder(format);
    }
    const factory = this.options.wasm[format];
    if (factory === undefined || !this.options.wasmAvailable || this.failed.has(format)) {
      throw new ImageError('encoder-unavailable', `No ${format} encoder here`, { format });
    }
    let loading = this.loaded.get(format);
    if (loading === undefined) {
      loading = factory();
      this.loaded.set(format, loading);
    }
    try {
      return await loading;
    } catch (cause) {
      this.loaded.delete(format);
      this.failed.add(format);
      throw new ImageError('encoder-unavailable', `The ${format} encoder did not load`, {
        format,
        cause,
      });
    }
  }
}
