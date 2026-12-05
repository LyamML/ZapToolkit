import type { OutputFormat } from './EncodeSettings';
import type { PipelineHooks, PipelineJob, PipelineResult } from './ImagePipeline';

/**
 * What the worker decodes: the user's file, or pixels the page drew itself (an SVG, drawn as
 * an image in the page because a worker cannot).
 */
export type ProcessSource =
  | { readonly kind: 'file'; readonly file: Blob }
  | { readonly kind: 'pixels'; readonly image: ImageBitmap };

/** One image to write; the original, for A3, is the file of a `file` source. */
export type ProcessRequest = Omit<PipelineJob<ProcessSource>, 'original'>;

/**
 * Writes images off the main thread (port of the application layer, implemented by the worker
 * client). Each image has 30 s; past them it fails with `timeout`.
 */
export interface ImageProcessor {
  /** The formats this browser can write, WebAssembly encoders included. */
  writable(): Promise<Set<OutputFormat>>;
  /** @throws ImageError `unreadable`, `encode-failed`, `encoder-unavailable`, `timeout`, `cancelled`. */
  process(request: ProcessRequest, hooks?: PipelineHooks): Promise<PipelineResult>;
  /** Abandons every image under way: they fail with `cancelled`. */
  cancelAll(): void;
}
