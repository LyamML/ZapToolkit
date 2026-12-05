import type { QrMatrix } from './QrMatrix';
import type { QrStyle } from './QrStyle';

const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;
/** Room between the edge of the logo's square and the picture, as a share of the square. */
const LOGO_PADDING = 0.12;
const LOGO_CORNER = 0.15;
/** Default display size of the file, in pixels per module; the drawing itself is vector. */
const PIXELS_PER_MODULE = 10;

/** Numbers only, rounded to 3 decimals, without trailing zeros. */
function number(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

/**
 * Writes a QR code as SVG, by Zap rather than by the library (spec § 4.2). The file only
 * holds numbers, two colours checked by `HexColor`, and the logo as a PNG that the page
 * redrew itself: no text of the user, no script, no metadata, no mark of Zap.
 */
export class QrSvgWriter {
  /**
   * @param logoPngBase64 The redrawn logo, base64 PNG; used only when the style has a logo.
   * @throws RangeError when the logo data is not base64.
   */
  write(matrix: QrMatrix, style: QrStyle, logoPngBase64?: string): string {
    const margin = style.marginModules;
    const side = matrix.size + 2 * margin;
    const parts = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${number(side)} ${number(side)}"` +
        ` width="${number(side * PIXELS_PER_MODULE)}" height="${number(side * PIXELS_PER_MODULE)}"` +
        ' shape-rendering="crispEdges">',
      `<rect width="${number(side)}" height="${number(side)}" fill="${style.background.toString()}"/>`,
      `<path fill="${style.foreground.toString()}" d="${QrSvgWriter.modules(matrix, margin)}"/>`,
    ];
    const box = style.logoBox(matrix.size);
    if (box !== undefined && logoPngBase64 !== undefined) {
      if (!BASE64.test(logoPngBase64)) {
        throw new RangeError('The logo must be base64 PNG data');
      }
      const x = box.x + margin;
      const y = box.y + margin;
      const inset = box.size * LOGO_PADDING;
      parts.push(
        `<rect x="${number(x)}" y="${number(y)}" width="${number(box.size)}"` +
          ` height="${number(box.size)}" rx="${number(box.size * LOGO_CORNER)}"` +
          ` fill="${style.background.toString()}"/>`,
        `<image x="${number(x + inset)}" y="${number(y + inset)}"` +
          ` width="${number(box.size - 2 * inset)}" height="${number(box.size - 2 * inset)}"` +
          ` href="data:image/png;base64,${logoPngBase64}"/>`,
      );
    }
    parts.push('</svg>');
    return parts.join('');
  }

  /** One rectangle per horizontal run of dark modules: a small file, crisp at any size. */
  private static modules(matrix: QrMatrix, margin: number): string {
    const commands: string[] = [];
    for (let y = 0; y < matrix.size; y += 1) {
      let x = 0;
      while (x < matrix.size) {
        if (!matrix.isDark(x, y)) {
          x += 1;
          continue;
        }
        const start = x;
        while (x < matrix.size && matrix.isDark(x, y)) {
          x += 1;
        }
        const run = x - start;
        commands.push(
          `M${String(start + margin)} ${String(y + margin)}h${String(run)}v1h-${String(run)}z`,
        );
      }
    }
    return commands.join('');
  }
}
