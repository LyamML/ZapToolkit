import type { OutputFormat } from '../../engines/image/EncodeSettings';
import { ImageError } from '../../engines/image/ImageError';
import { ImageInspector } from '../../engines/image/ImageInspector';
import type { ImageLimits } from '../../engines/image/ImageLimits';
import type { ImageSize } from '../../engines/image/ImageSignature';
import { OutputFormats } from '../../engines/image/OutputFormats';
import { planSymmetry, type SymmetrySettings } from '../../engines/image/Symmetry';
import { CanvasSvgDrawer } from '../image-optimizer/canvas';

/** Longest side of the preview: sharp on screen, and light enough to follow the pointer. */
const PREVIEW_SIDE = 1600;

/** Quality of the JPEG and WebP written: no visible loss. */
const QUALITY = 0.92;

/** What this tool writes: the browser's own encoders. AVIF goes to PNG, without loss. */
const WRITABLE: ReadonlySet<OutputFormat> = new Set(['jpeg', 'png', 'webp']);

/** An image ready to be mirrored, upright, at full size and at preview size. */
export interface OpenedImage {
  readonly name: string;
  readonly size: ImageSize;
  readonly format: OutputFormat;
  readonly full: ImageBitmap;
  readonly preview: ImageBitmap;
}

export interface WrittenImage {
  readonly bytes: Uint8Array;
  readonly format: OutputFormat;
}

/** What the tool asks of the browser; replaced in the tests, where there is no canvas. */
export interface SymmetryImaging {
  /** @throws ImageError when the file is refused or cannot be read. */
  open(file: File): Promise<OpenedImage>;
  /** Draws the whole mirrored image on a canvas, at preview size; the crop is left out. */
  paint(canvas: HTMLCanvasElement, image: OpenedImage, settings: SymmetrySettings): void;
  /** @throws ImageError `encode-failed`. */
  write(image: OpenedImage, settings: SymmetrySettings): Promise<WrittenImage>;
  close(image: OpenedImage): void;
}

/** Draws `image` mirrored on a canvas of the size of the frame, or of the whole image. */
function draw(
  canvas: HTMLCanvasElement,
  image: ImageBitmap,
  settings: SymmetrySettings,
  whole: boolean,
): void {
  const { columns, rows, frame } = planSymmetry(image, settings);
  const area = whole ? { x: 0, y: 0, width: image.width, height: image.height } : frame;
  canvas.width = area.width;
  canvas.height = area.height;
  const drawing = canvas.getContext('2d', { colorSpace: 'srgb' });
  if (drawing === null || canvas.width !== area.width || canvas.height !== area.height) {
    throw new ImageError('encode-failed', 'The canvas could not be created at this size');
  }
  drawing.imageSmoothingEnabled = false; // Pixel for pixel: nothing to smooth.
  for (const column of columns) {
    for (const row of rows) {
      const { length: width, flipped: flipX } = column;
      const { length: height, flipped: flipY } = row;
      const x = column.to - area.x + (flipX ? width : 0);
      const y = row.to - area.y + (flipY ? height : 0);
      drawing.setTransform(flipX ? -1 : 1, 0, 0, flipY ? -1 : 1, x, y);
      drawing.drawImage(image, column.from, row.from, width, height, 0, 0, width, height);
    }
  }
}

const formatOf = (type: string): OutputFormat | undefined =>
  [...WRITABLE].find((format) => OutputFormats.mimeType(format) === type);

/** The image work done by the page itself: a mirror is a few copies, with no need of a worker. */
export class CanvasSymmetryImaging implements SymmetryImaging {
  private readonly inspector: ImageInspector;

  constructor(limits: ImageLimits) {
    this.inspector = new ImageInspector(limits);
  }

  async open(file: File): Promise<OpenedImage> {
    const { format, size } = await this.inspector.inspect(file);
    try {
      const full =
        format === 'svg'
          ? await new CanvasSvgDrawer().draw(file, size, {
              ...size,
              crop: { x: 0, y: 0, ...size },
            })
          : await createImageBitmap(file);
      const scale = Math.min(1, PREVIEW_SIDE / Math.max(full.width, full.height));
      const preview = await createImageBitmap(full, {
        resizeWidth: Math.max(1, Math.round(full.width * scale)),
        resizeHeight: Math.max(1, Math.round(full.height * scale)),
        resizeQuality: 'high',
      });
      return {
        name: file.name,
        // The decoded size: a photo stored sideways is upright here, not in its header.
        size: { width: full.width, height: full.height },
        format: OutputFormats.resolve(format, format === 'avif' ? 'png' : 'keep', WRITABLE).format,
        full,
        preview,
      };
    } catch (cause) {
      throw new ImageError(format === 'svg' ? 'svg-unreadable' : 'unreadable', 'Not decoded', {
        fileName: file.name,
        cause,
      });
    }
  }

  paint(canvas: HTMLCanvasElement, image: OpenedImage, settings: SymmetrySettings): void {
    draw(canvas, image.preview, settings, true);
  }

  async write(image: OpenedImage, settings: SymmetrySettings): Promise<WrittenImage> {
    const canvas = document.createElement('canvas');
    try {
      draw(canvas, image.full, settings, false);
      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, OutputFormats.mimeType(image.format), QUALITY);
      });
      // A browser that cannot write WebP answers PNG: the name follows what was written.
      const format = formatOf(blob?.type ?? '');
      if (blob === null || format === undefined) {
        throw new ImageError('encode-failed', 'The browser wrote nothing');
      }
      return { bytes: new Uint8Array(await blob.arrayBuffer()), format };
    } finally {
      canvas.width = 0; // Frees the pixels at once.
    }
  }

  close(image: OpenedImage): void {
    image.full.close();
    image.preview.close();
  }
}
