import type { JpegCodec } from '../engines/pdf/edit/ImageAreaEraser';
import type { ZapFontSource } from '../engines/pdf/edit/TextPainter';

const FILES: Readonly<Record<string, string>> = {
  'false/false': 'LiberationSans-Regular.ttf',
  'true/false': 'LiberationSans-Bold.ttf',
  'false/true': 'LiberationSans-Italic.ttf',
  'true/true': 'LiberationSans-BoldItalic.ttf',
};

/** Liberation Sans, served by the site itself (no CDN), fetched only when a text needs it. */
export function liberationFromSite(origin: string): ZapFontSource {
  return {
    async load(bold: boolean, italic: boolean): Promise<Uint8Array> {
      const file = FILES[`${String(bold)}/${String(italic)}`] ?? 'LiberationSans-Regular.ttf';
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

  async encode(rgba: Uint8ClampedArray, width: number, height: number): Promise<Uint8Array> {
    const canvas = new OffscreenCanvas(width, height);
    context2d(canvas).putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 });
    return new Uint8Array(await blob.arrayBuffer());
  }
}
