import type { QrMatrix } from './QrMatrix';
import type { QrStyle } from './QrStyle';
import type { RgbaImage } from './RgbaImage';

/** Where the logo's picture goes, in pixels, inside its background square. */
export interface PixelRect {
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

export interface RasterizedQr {
  /** Modules, margin and the logo's background square, ready for a canvas. */
  readonly image: RgbaImage;
  /** The square the logo's picture is drawn in, when the style has a logo. */
  readonly logo: PixelRect | undefined;
}

/** Same proportions as the SVG file (`QrSvgWriter`): what is saved looks the same. */
const LOGO_PADDING = 0.12;
const LOGO_CORNER = 0.15;

/**
 * Draws a code into raw pixels, at a whole number of pixels per module so that every module
 * stays crisp; the pixels left over widen the margin evenly. The page only adds the logo's
 * picture and encodes the PNG; the same pixels are read back by the readability check.
 */
export class QrRasterizer {
  /** @param side Width and height of the image, in pixels (at least one pixel per module). */
  rasterize(matrix: QrMatrix, style: QrStyle, side: number): RasterizedQr {
    const modules = matrix.size + 2 * style.marginModules;
    const scale = Math.floor(side / modules);
    if (!Number.isInteger(side) || scale < 1) {
      throw new RangeError(`${String(side)} px cannot hold ${String(modules)} modules`);
    }
    const origin = Math.floor((side - matrix.size * scale) / 2);
    const data = new Uint8ClampedArray(side * side * 4);
    const [backRed, backGreen, backBlue] = style.background.rgb();
    const [foreRed, foreGreen, foreBlue] = style.foreground.rgb();
    for (let offset = 0; offset < data.length; offset += 4) {
      data.set([backRed, backGreen, backBlue, 255], offset);
    }
    for (let y = 0; y < matrix.size; y += 1) {
      for (let x = 0; x < matrix.size; x += 1) {
        if (matrix.isDark(x, y)) {
          QrRasterizer.fill(data, side, origin + x * scale, origin + y * scale, scale, [
            foreRed,
            foreGreen,
            foreBlue,
          ]);
        }
      }
    }
    const box = style.logoBox(matrix.size);
    if (box === undefined) {
      return { image: { width: side, height: side, data }, logo: undefined };
    }
    const plate = {
      x: origin + box.x * scale,
      y: origin + box.y * scale,
      size: box.size * scale,
    };
    QrRasterizer.roundedSquare(data, side, plate, [backRed, backGreen, backBlue]);
    const inset = plate.size * LOGO_PADDING;
    return {
      image: { width: side, height: side, data },
      logo: { x: plate.x + inset, y: plate.y + inset, size: plate.size - 2 * inset },
    };
  }

  private static fill(
    data: Uint8ClampedArray,
    side: number,
    left: number,
    top: number,
    size: number,
    rgb: readonly number[],
  ): void {
    for (let y = top; y < top + size; y += 1) {
      for (let x = left; x < left + size; x += 1) {
        data.set(rgb, (y * side + x) * 4);
      }
    }
  }

  /** Paints the logo's square with rounded corners, testing each pixel centre. */
  private static roundedSquare(
    data: Uint8ClampedArray,
    side: number,
    square: PixelRect,
    rgb: readonly number[],
  ): void {
    const radius = square.size * LOGO_CORNER;
    const right = square.x + square.size;
    const bottom = square.y + square.size;
    for (let y = Math.floor(square.y); y < Math.ceil(bottom); y += 1) {
      for (let x = Math.floor(square.x); x < Math.ceil(right); x += 1) {
        const cx = x + 0.5;
        const cy = y + 0.5;
        const dx = Math.max(square.x + radius - cx, 0, cx - (right - radius));
        const dy = Math.max(square.y + radius - cy, 0, cy - (bottom - radius));
        const inside = cx >= square.x && cx <= right && cy >= square.y && cy <= bottom;
        if (inside && dx * dx + dy * dy <= radius * radius) {
          data.set(rgb, (y * side + x) * 4);
        }
      }
    }
  }
}
