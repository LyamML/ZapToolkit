import { ImageError } from './ImageError';
import type { ImageLimits } from './ImageLimits';
import {
  ImageSignature,
  type ByteSource,
  type ImageFormat,
  type ImageSize,
} from './ImageSignature';
import { SvgSignature } from './SvgSignature';

/** Every format the tool takes in: the browser's raster formats, and SVG. */
export type SourceFormat = ImageFormat | 'svg';

/** A file the tool accepted: its real format and its size (declared size for an SVG). */
export interface InspectedImage {
  readonly format: SourceFormat;
  readonly size: ImageSize;
}

/** A file as the inspector reads it: bytes on demand, and a name for the messages. */
export interface InspectedSource extends ByteSource {
  readonly name: string;
}

/**
 * Checks a file before anything decodes it (spec § 2.1, point 3): weight, real format by its
 * content (never its name), and size from the header, so a bomb is refused unopened.
 */
export class ImageInspector {
  constructor(private readonly limits: ImageLimits) {}

  /**
   * @throws ImageError `too-heavy`, `not-an-image`, `heic`, `unreadable` (no size in the
   * header), `too-many-pixels` or `svg-unreadable`.
   */
  async inspect(file: InspectedSource): Promise<InspectedImage> {
    const fileName = file.name;
    this.limits.assertBytes(file.size, fileName);
    const header = await ImageSignature.inspect(file);
    if (header.format !== undefined) {
      if (header.size === undefined) {
        throw new ImageError('unreadable', 'No size in the header', { fileName });
      }
      this.limits.assertPixels(header.size, fileName);
      return { format: header.format, size: header.size };
    }
    const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
    if (ImageSignature.isHeic(head)) {
      throw new ImageError('heic', 'HEIC is not supported', { fileName });
    }
    if (SvgSignature.looksLikeSvg(head)) {
      return { format: 'svg', size: await this.svgSize(file) };
    }
    throw new ImageError('not-an-image', 'Not an image the tool takes', { fileName });
  }

  private async svgSize(file: InspectedSource): Promise<ImageSize> {
    if (file.size > this.limits.maxSvgBytes) {
      throw new ImageError('svg-unreadable', 'SVG over 2 MB', { fileName: file.name });
    }
    const text = new TextDecoder().decode(await file.slice(0, file.size).arrayBuffer());
    const svg = SvgSignature.read(text);
    if (svg === undefined) {
      throw new ImageError('svg-unreadable', 'SVG refused', { fileName: file.name });
    }
    return svg.size;
  }
}
