/// <reference lib="webworker" />
import type { OutputFormat } from '../engines/image/EncodeSettings';
import type { PixelEncoder } from '../engines/image/EncoderRouter';
import type { DecodedImage, ImageRenderer } from '../engines/image/ImagePipeline';
import type { ProcessSource } from '../engines/image/ImageProcessor';
import { ResizePlan, type DrawPlan } from '../engines/image/ResizePlan';

/** Every canvas of the tool works in sRGB: the web's colour space (D-050 § 3). */
const CONTEXT: CanvasRenderingContext2DSettings = { colorSpace: 'srgb' };

function context(canvas: OffscreenCanvas): OffscreenCanvasRenderingContext2D {
  const drawing = canvas.getContext('2d', CONTEXT);
  if (drawing === null) {
    throw new Error('No 2D canvas in this worker');
  }
  drawing.imageSmoothingEnabled = true;
  drawing.imageSmoothingQuality = 'high';
  return drawing;
}

interface Decoded extends DecodedImage {
  readonly bitmap: ImageBitmap;
}

/**
 * Decodes and draws images with the browser, in the worker. Decoding applies the EXIF
 * orientation and converts colours to sRGB; drawing alone keeps only pixels, so every piece
 * of metadata (GPS position, camera, date) is left behind.
 */
export class CanvasImageRenderer implements ImageRenderer<ProcessSource, OffscreenCanvas> {
  async decode(source: ProcessSource): Promise<DecodedImage> {
    const bitmap =
      source.kind === 'pixels'
        ? source.image
        : // The EXIF orientation is applied by default; older browsers refuse the value
          // `imageOrientation: 'from-image'` itself, so it is not written.
          await createImageBitmap(source.file, { colorSpaceConversion: 'default' });
    const decoded: Decoded = {
      bitmap,
      width: bitmap.width,
      height: bitmap.height,
      close: () => {
        bitmap.close();
      },
    };
    return decoded;
  }

  /** Halves first when shrinking a lot (`ResizePlan.steps`): no stair steps, no moiré. */
  render(
    image: DecodedImage,
    plan: DrawPlan,
    background: string | undefined,
  ): Promise<OffscreenCanvas> {
    const { bitmap } = image as Decoded;
    const { crop } = plan;
    let current: CanvasImageSource = bitmap;
    let area = crop;
    const steps = ResizePlan.steps({ width: crop.width, height: crop.height }, plan);
    let canvas = new OffscreenCanvas(1, 1);
    steps.forEach((step, index) => {
      const last = index === steps.length - 1;
      const next = new OffscreenCanvas(step.width, step.height);
      const drawing = context(next);
      if (last && background !== undefined) {
        drawing.fillStyle = background;
        drawing.fillRect(0, 0, step.width, step.height);
      }
      drawing.drawImage(
        current,
        area.x,
        area.y,
        area.width,
        area.height,
        0,
        0,
        step.width,
        step.height,
      );
      if (current instanceof OffscreenCanvas) {
        current.width = 0; // Frees the intermediate step at once.
      }
      current = next;
      canvas = next;
      area = { x: 0, y: 0, width: step.width, height: step.height };
    });
    return Promise.resolve(canvas);
  }

  release(rendered: OffscreenCanvas): void {
    rendered.width = 0;
    rendered.height = 0;
  }
}

/** JPEG, PNG and WebP written by the browser itself. */
export class CanvasPixelEncoder implements PixelEncoder<OffscreenCanvas> {
  constructor(readonly format: OutputFormat) {}

  async encode(canvas: OffscreenCanvas, quality: number): Promise<Uint8Array> {
    const type = `image/${this.format}`;
    const blob = await canvas.convertToBlob({ type, quality: quality / 100 });
    // A browser asked for a format it does not write answers PNG, without an error.
    if (blob.type !== type) {
      throw new Error(`The browser wrote ${blob.type} instead of ${type}`);
    }
    return new Uint8Array(await blob.arrayBuffer());
  }
}

/** The formats this browser writes itself: an image of 1 × 1 px tried in each. */
export async function nativeFormats(): Promise<Set<OutputFormat>> {
  const formats = new Set<OutputFormat>(['jpeg', 'png']);
  for (const format of ['webp', 'avif'] as const) {
    const canvas = new OffscreenCanvas(1, 1);
    context(canvas).fillRect(0, 0, 1, 1);
    const blob = await canvas.convertToBlob({ type: `image/${format}` }).catch(() => undefined);
    if (blob?.type === `image/${format}`) {
      formats.add(format);
    }
  }
  return formats;
}

/** The smallest valid WebAssembly module: a browser that can compile it can run jSquash. */
const EMPTY_MODULE = Uint8Array.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);

export function webAssemblyAvailable(): boolean {
  try {
    return typeof WebAssembly === 'object' && WebAssembly.validate(EMPTY_MODULE);
  } catch {
    return false;
  }
}

/** The RGBA pixels of a drawn image, for the WebAssembly encoders. */
export function pixelsOf(canvas: OffscreenCanvas): ImageData {
  return context(canvas).getImageData(0, 0, canvas.width, canvas.height);
}
