import { ImageError } from '../engines/image/ImageError';
import type { ImagePipeline } from '../engines/image/ImagePipeline';
import type { ProcessSource } from '../engines/image/ImageProcessor';
import type { ImageEncoderLoading, ImageRequest, ImageResponse } from './imageProtocol';

/**
 * Runs inside the image Web Worker: decodes, sizes and encodes images there, so a large or
 * crafted image never freezes the page; the page stops the worker after 30 s.
 */
export class ImageWorkerHost<R> {
  constructor(private readonly pipeline: ImagePipeline<ProcessSource, R>) {}

  async handle(
    request: ImageRequest,
    notify: (message: ImageEncoderLoading) => void,
  ): Promise<ImageResponse> {
    const { id } = request;
    if (request.type === 'probe') {
      return { id, ok: true, writable: [...this.pipeline.writable()] };
    }
    const { source } = request;
    try {
      const result = await this.pipeline.process(
        {
          source,
          sourceFormat: request.sourceFormat,
          original: source.kind === 'file' ? source.file : undefined,
          output: request.output,
          quality: request.quality,
          size: request.size,
          background: request.background,
          enlarge: request.enlarge,
        },
        {
          encoderLoading: (format) => {
            notify({ id, kind: 'encoder-loading', format });
          },
        },
      );
      return { id, ok: true, result };
    } catch (error) {
      // Only a code crosses back: never image content, never a stack trace.
      if (error instanceof ImageError) {
        return error.format === undefined
          ? { id, ok: false, code: error.code }
          : { id, ok: false, code: error.code, format: error.format };
      }
      return { id, ok: false, code: 'encode-failed' };
    }
  }
}
