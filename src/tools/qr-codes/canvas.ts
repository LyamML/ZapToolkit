import { ImageScale } from '../../engines/image/ImageScale';
import type { RasterizedQr } from '../../engines/qr/QrRasterizer';
import type { RgbaImage } from '../../engines/qr/RgbaImage';
import type { LogoDrawer, PaintedQr, PreparedLogo, QrPainter } from './QrCreatorSession';

/** A logo never needs more (spec § 3). */
const LOGO_SIDE = 512;
/** Camera frames are read at this size at most: enough for a code that fills the viewfinder. */
const FRAME_SIDE = 1024;

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const drawing = canvas.getContext('2d', { willReadFrequently: true });
  if (drawing === null) {
    throw new Error('Canvas 2D is not available');
  }
  return drawing;
}

function canvasOf(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** A PNG of the canvas; it carries no metadata (spec § 5, information disclosure). */
function pngOf(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) {
        reject(new Error('The canvas gave no image'));
      } else {
        resolve(blob);
      }
    }, 'image/png');
  });
}

function base64Of(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

/** Puts the engine's pixels on a canvas, adds the logo's picture, and encodes the PNG. */
export class CanvasQrPainter implements QrPainter {
  paint(raster: RasterizedQr, logo: PreparedLogo | undefined): Promise<PaintedQr> {
    const { image } = raster;
    const canvas = canvasOf(image.width, image.height);
    const drawing = context(canvas);
    drawing.putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width), 0, 0);
    if (logo !== undefined && raster.logo !== undefined) {
      const { x, y, size } = raster.logo;
      drawing.drawImage(logo.picture, x, y, size, size);
    }
    const { data } = drawing.getImageData(0, 0, image.width, image.height);
    return Promise.resolve({
      pixels: { width: image.width, height: image.height, data },
      png: () => pngOf(canvas),
    });
  }
}

/**
 * Redraws a logo at 512 px at most, into a square: the original file (and its metadata, such
 * as a GPS position) never goes into the code (spec § 5).
 */
export class CanvasLogoDrawer implements LogoDrawer {
  async draw(file: File): Promise<PreparedLogo> {
    const bitmap = await createImageBitmap(file);
    try {
      const fitted = ImageScale.fit({ width: bitmap.width, height: bitmap.height }, LOGO_SIDE);
      const side = Math.max(fitted.width, fitted.height);
      const canvas = canvasOf(side, side);
      context(canvas).drawImage(
        bitmap,
        (side - fitted.width) / 2,
        (side - fitted.height) / 2,
        fitted.width,
        fitted.height,
      );
      const png = new Uint8Array(await (await pngOf(canvas)).arrayBuffer());
      return { name: file.name, pngBase64: base64Of(png), picture: canvas };
    } finally {
      bitmap.close();
    }
  }
}

/** Copies the current frame of the video into pixels, or `undefined` while it has none. */
export function frameGrabber(video: () => HTMLVideoElement | null): () => RgbaImage | undefined {
  let canvas: HTMLCanvasElement | undefined;
  return () => {
    const element = video();
    if (element === null || element.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      return undefined;
    }
    const size = ImageScale.fit(
      { width: element.videoWidth, height: element.videoHeight },
      FRAME_SIDE,
    );
    canvas ??= document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const drawing = context(canvas);
    drawing.drawImage(element, 0, 0, size.width, size.height);
    const { data } = drawing.getImageData(0, 0, size.width, size.height);
    return { width: size.width, height: size.height, data };
  };
}
