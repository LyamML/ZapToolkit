import type { ImageSize } from '../../engines/image/ImageSignature';
import type { DrawPlan } from '../../engines/image/ResizePlan';
import type { SvgDrawer } from './ImageOptimizerSession';

/**
 * Draws an SVG in the page, where a worker cannot (spec A6): read as an `<img>` from a blob
 * address, so no script runs and nothing outside the file loads, then drawn on a canvas at the
 * size of the plan (a vector drawing stays sharp when enlarged) and handed over as pixels.
 * The SVG is never put in the page itself.
 */
export class CanvasSvgDrawer implements SvgDrawer {
  async draw(file: Blob, size: ImageSize, plan: DrawPlan): Promise<ImageBitmap> {
    const address = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.decoding = 'async';
      image.src = address;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = plan.width;
      canvas.height = plan.height;
      const drawing = canvas.getContext('2d', { colorSpace: 'srgb' });
      // A canvas too big for this browser comes back smaller or without a context: drawing on
      // it would give a blank or cut image, so the SVG fails cleanly instead (E5).
      if (drawing === null || canvas.width !== plan.width || canvas.height !== plan.height) {
        throw new Error('The canvas could not be created at this size');
      }
      const scaleX = plan.width / plan.crop.width;
      const scaleY = plan.height / plan.crop.height;
      drawing.drawImage(
        image,
        -plan.crop.x * scaleX,
        -plan.crop.y * scaleY,
        size.width * scaleX,
        size.height * scaleY,
      );
      const bitmap = await createImageBitmap(canvas);
      canvas.width = 0;
      return bitmap;
    } finally {
      URL.revokeObjectURL(address);
    }
  }
}

/** Whether this browser has what the tool needs: a worker, `createImageBitmap`, `OffscreenCanvas` (E10). */
export function browserCanProcessImages(): boolean {
  return (
    typeof Worker === 'function' &&
    typeof createImageBitmap === 'function' &&
    typeof OffscreenCanvas === 'function'
  );
}
