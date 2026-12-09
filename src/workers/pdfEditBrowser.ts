import type { JpegCodec } from '../engines/pdf/edit/ImageAreaEraser';
import { liberationName, type ZapFontSource } from '../engines/pdf/edit/TextPainter';

/** Liberation Sans, Serif and Mono, served by the site itself (no CDN), fetched when needed. */
export function liberationFromSite(origin: string): ZapFontSource {
  return {
    async load(family, bold, italic): Promise<Uint8Array> {
      const name = liberationName({ family, bold, italic });
      const file = name.includes('-') ? `${name}.ttf` : `${name}-Regular.ttf`;
      const response = await fetch(new URL(`/fonts/liberation/${file}`, origin));
      if (!response.ok) {
        throw new Error(`Font not served: ${String(response.status)}`);
      }
      return new Uint8Array(await response.arrayBuffer());
    },
  };
}

function context2d(canvas: OffscreenCanvas): OffscreenCanvasRenderingContext2D {
  const context = canvas.getContext('2d');
  if (context === null) {
    throw new Error('No 2D context');
  }
  return context;
}

/** JPEG pixels through the browser's own decoder and encoder, in the worker. */
export class BrowserJpegCodec implements JpegCodec {
  async decode(
    bytes: Uint8Array,
  ): Promise<{ width: number; height: number; rgba: Uint8ClampedArray }> {
    const bitmap = await createImageBitmap(new Blob([bytes.slice()], { type: 'image/jpeg' }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = context2d(canvas);
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const data = context.getImageData(0, 0, canvas.width, canvas.height);
    return { width: data.width, height: data.height, rgba: data.data };
  }

  async encode(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    quality = 0.92,
  ): Promise<Uint8Array> {
    const canvas = new OffscreenCanvas(width, height);
    context2d(canvas).putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
    return new Uint8Array(await blob.arrayBuffer());
  }
}
