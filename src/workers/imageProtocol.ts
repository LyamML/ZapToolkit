import type { OutputFormat } from '../engines/image/EncodeSettings';
import type { ImageErrorCode } from '../engines/image/ImageError';
import type { PipelineResult } from '../engines/image/ImagePipeline';
import type { ProcessRequest } from '../engines/image/ImageProcessor';

/** Messages between the page and the image Web Worker, which decodes and encodes images. */

export type ImageRequestBody =
  /** Which formats can be written here. */
  | { readonly type: 'probe' }
  /** One image to write. */
  | ({ readonly type: 'process' } & ProcessRequest);

export type ImageRequest = ImageRequestBody & { readonly id: number };

export type ImageResponse =
  | { readonly id: number; readonly ok: true; readonly writable: readonly OutputFormat[] }
  | { readonly id: number; readonly ok: true; readonly result: PipelineResult }
  | {
      readonly id: number;
      readonly ok: false;
      readonly code: ImageErrorCode;
      readonly format?: OutputFormat;
    };

/** Sent as soon as the worker takes a request up: its 30 s start then. */
export interface ImageStarted {
  readonly id: number;
  readonly kind: 'started';
}

/** A WebAssembly encoder is downloading for this request (A4). */
export interface ImageEncoderLoading {
  readonly id: number;
  readonly kind: 'encoder-loading';
  readonly format: OutputFormat;
}

/** Everything the worker sends back. */
export type ImageWorkerMessage = ImageStarted | ImageEncoderLoading | ImageResponse;
