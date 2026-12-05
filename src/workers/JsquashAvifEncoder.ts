/// <reference lib="webworker" />
import type { PixelEncoder } from '../engines/image/EncoderRouter';
import { pixelsOf } from './CanvasImageRenderer';

/** The part of the jSquash AVIF module Zap calls (libavif compiled to WebAssembly). */
interface AvifModule {
  encode(
    data: BufferSource,
    width: number,
    height: number,
    options: Record<string, unknown>,
  ): Uint8Array | null;
}

/** Fast enough for a preview in a few seconds (spec § 3), still smaller than WebP. */
const SPEED = 8;

/**
 * Writes AVIF with jSquash (`@jsquash/avif`, D-050 § 2). Loaded by `import()` the first time
 * AVIF is needed: the JavaScript and its `.wasm` (3.4 MB) come from Zap's own `/assets/`, never
 * a CDN. Only the single-threaded encoder is used: the multithreaded one needs
 * SharedArrayBuffer, hence COEP. It gets pixels decoded by the browser, never the user's file,
 * and writes no metadata.
 */
export class JsquashAvifEncoder implements PixelEncoder<OffscreenCanvas> {
  readonly format = 'avif';

  private constructor(
    private readonly module: AvifModule,
    private readonly defaults: Record<string, unknown>,
  ) {}

  static async load(): Promise<JsquashAvifEncoder> {
    const [codec, wasm, meta] = await Promise.all([
      import('@jsquash/avif/codec/enc/avif_enc.js'),
      import('@jsquash/avif/codec/enc/avif_enc.wasm?url'),
      import('@jsquash/avif/meta.js'),
    ]);
    const factory = codec.default as unknown as (options: object) => Promise<AvifModule>;
    const module = await factory({ noInitialRun: true, locateFile: () => wasm.default });
    return new JsquashAvifEncoder(
      module,
      meta.defaultOptions as unknown as Record<string, unknown>,
    );
  }

  encode(canvas: OffscreenCanvas, quality: number): Promise<Uint8Array> {
    const image = pixelsOf(canvas);
    const output = this.module.encode(
      new Uint8Array(image.data.buffer),
      image.width,
      image.height,
      {
        ...this.defaults,
        quality,
        speed: SPEED,
      },
    );
    if (output === null) {
      return Promise.reject(new Error('AVIF encoding failed'));
    }
    return Promise.resolve(output.slice());
  }
}
