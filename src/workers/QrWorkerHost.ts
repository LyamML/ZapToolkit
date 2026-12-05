import type { FoundQrCode, QrFinder } from '../engines/qr/QrFinder';
import type { RgbaImage } from '../engines/qr/RgbaImage';
import type { QrRequest, QrResponse } from './qrProtocol';

/** An image file turned into pixels, maybe scaled down. */
export interface DecodedPixels {
  readonly image: RgbaImage;
  /** Width and height of the file itself. */
  readonly width: number;
  readonly height: number;
  /** From the file's size to the pixels' size, 1 or less. */
  readonly scale: number;
}

/** Decodes an image file into pixels, its longer side brought down to `maxSide` if given. */
export interface PixelReader {
  read(file: Blob, maxSide?: number): Promise<DecodedPixels>;
}

/** Search first on a smaller copy: fast, and enough for most photos (spec § 3). */
export const SEARCH_SIDE = 2048;

/**
 * Runs inside the QR Web Worker: decodes images and looks for codes there, so that a large
 * or crafted image never freezes the page; the page stops the worker after 10 s.
 */
export class QrWorkerHost {
  constructor(
    private readonly finder: QrFinder,
    private readonly pixels: PixelReader,
  ) {}

  async handle(request: QrRequest): Promise<QrResponse> {
    try {
      if (request.type === 'decode') {
        const { image } = request;
        const codes = await this.finder.find(image);
        return { id: request.id, ok: true, codes, width: image.width, height: image.height };
      }
      return { id: request.id, ok: true, ...(await this.read(request.file)) };
    } catch {
      // Only a code crosses back: never image content, never a stack trace.
      return { id: request.id, ok: false, code: 'image-unreadable' };
    }
  }

  /** Small copy first; the full size again if it found nothing, to catch a small code. */
  private async read(file: Blob): Promise<{ codes: FoundQrCode[]; width: number; height: number }> {
    const small = await this.pixels.read(file, SEARCH_SIDE);
    let codes = await this.finder.find(small.image);
    let scale = small.scale;
    if (codes.length === 0 && small.scale < 1) {
      const full = await this.pixels.read(file);
      codes = await this.finder.find(full.image);
      scale = full.scale;
    }
    return {
      codes: codes.map(({ text, box }) => ({
        text,
        box: {
          x: box.x / scale,
          y: box.y / scale,
          width: box.width / scale,
          height: box.height / scale,
        },
      })),
      width: small.width,
      height: small.height,
    };
  }
}
