/// <reference lib="webworker" />
import type { PixelEncoder } from '../engines/image/EncoderRouter';
import { pixelsOf } from './CanvasImageRenderer';

/** The part of the jSquash WebP module Zap calls (libwebp compiled to WebAssembly). */
interface WebpModule {
  encode(
    data: BufferSource,
    width: number,
    height: number,
    options: Record<string, unknown>,
  ): Uint8Array | null;
}

/**
 * Writes WebP with jSquash (`@jsquash/webp`, D-050 § 2), only where the browser cannot (Safari
 * and iOS). Loaded by `import()` on first need, `.wasm` (0.3 MB) served by Zap; the plain build,
 * without SIMD, works in every browser that compiles WebAssembly.
 */
export class JsquashWebpEncoder implements PixelEncoder<OffscreenCanvas> {
  readonly format = 'webp';

  private constructor(
    private readonly module: WebpModule,
    private readonly defaults: Record<string, unknown>,
  ) {}

  static async load(): Promise<JsquashWebpEncoder> {
    const [codec, wasm, meta] = await Promise.all([
      import('@jsquash/webp/codec/enc/webp_enc.js'),
      import('@jsquash/webp/codec/enc/webp_enc.wasm?url'),
      import('@jsquash/webp/meta.js'),
    ]);
    const factory = codec.default as unknown as (options: object) => Promise<WebpModule>;
    const module = await factory({ noInitialRun: true, locateFile: () => wasm.default });
    return new JsquashWebpEncoder(
      module,
      meta.defaultOptions as unknown as Record<string, unknown>,
    );
  }

  encode(canvas: OffscreenCanvas, quality: number): Promise<Uint8Array> {
    const image = pixelsOf(canvas);
    const output = this.module.encode(image.data, image.width, image.height, {
      ...this.defaults,
      quality,
    });
    if (output === null) {
      return Promise.reject(new Error('WebP encoding failed'));
    }
    return Promise.resolve(output.slice());
  }
}
