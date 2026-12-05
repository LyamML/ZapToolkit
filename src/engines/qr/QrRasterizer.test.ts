import { HexColor } from './HexColor';
import { QrLibDecoder } from './QrLibDecoder';
import { QrLibEncoder } from './QrLibEncoder';
import { QrMatrix } from './QrMatrix';
import { QrRasterizer } from './QrRasterizer';
import { QrStyle, type LogoSize } from './QrStyle';
import { ReadabilityCheck } from './ReadabilityCheck';
import type { RgbaImage } from './RgbaImage';

const rasterizer = new QrRasterizer();
const encoder = new QrLibEncoder();

function pixel(image: RgbaImage, x: number, y: number): number[] {
  const offset = (y * image.width + x) * 4;
  return [...image.data.slice(offset, offset + 4)];
}

function cornerMatrix(): QrMatrix {
  const rows = Array.from({ length: 21 }, () => Array.from({ length: 21 }, () => false));
  (rows[0] as boolean[])[0] = true;
  return QrMatrix.fromRows(rows);
}

describe('QrRasterizer', () => {
  it('draws the image at the size asked, background around, modules in the ink colour', () => {
    const { image, logo } = rasterizer.rasterize(cornerMatrix(), QrStyle.standard(), 290);

    expect([image.width, image.height, image.data.length]).toEqual([290, 290, 290 * 290 * 4]);
    // 29 modules, 10 px each: the first dark module starts after a margin of 4 modules.
    expect(pixel(image, 39, 39)).toEqual([255, 255, 255, 255]);
    expect(pixel(image, 40, 40)).toEqual([0x1c, 0x1a, 0x14, 255]);
    expect(pixel(image, 49, 49)).toEqual([0x1c, 0x1a, 0x14, 255]);
    expect(pixel(image, 50, 50)).toEqual([255, 255, 255, 255]);
    expect(logo).toBeUndefined();
  });

  it('keeps whole pixels per module and centres the symbol in the extra pixels', () => {
    const { image } = rasterizer.rasterize(cornerMatrix(), QrStyle.standard(), 300);

    // 300 / 29 = 10 px per module, 10 px left over: 5 more on each side.
    expect(pixel(image, 44, 44)).toEqual([255, 255, 255, 255]);
    expect(pixel(image, 45, 45)).toEqual([0x1c, 0x1a, 0x14, 255]);
  });

  it('uses the colours of the style', () => {
    const style = QrStyle.standard().with({
      foreground: HexColor.parse('#FF0000'),
      background: HexColor.parse('#00FF00'),
      marginModules: 0,
    });
    const { image } = rasterizer.rasterize(cornerMatrix(), style, 21);

    expect(pixel(image, 0, 0)).toEqual([255, 0, 0, 255]);
    expect(pixel(image, 1, 0)).toEqual([0, 255, 0, 255]);
  });

  it('refuses a size too small for one pixel per module', () => {
    expect(() => rasterizer.rasterize(cornerMatrix(), QrStyle.standard(), 28)).toThrow(RangeError);
  });

  it('clears a background square for the logo and says where its picture goes', () => {
    const matrix = encoder.encode('a'.repeat(40), 'H');
    const style = QrStyle.standard().with({ logoSize: 'medium' });
    const { image, logo } = rasterizer.rasterize(matrix, style, 1000);

    expect(logo).toBeDefined();
    const centre = Math.round((logo?.x ?? 0) + (logo?.size ?? 0) / 2);
    expect(pixel(image, centre, centre)).toEqual([255, 255, 255, 255]);
  });

  it.each(['small', 'medium', 'large'] as LogoSize[])(
    'keeps a 100-byte code at level H readable with a %s logo',
    async (logoSize) => {
      const text = 'https://exemple.fr/'.padEnd(100, 'x');
      const style = QrStyle.standard().with({ logoSize });
      const { image } = rasterizer.rasterize(encoder.encode(text, 'H'), style, 600);

      const result = await new ReadabilityCheck(new QrLibDecoder()).verify(image, {
        text,
        style,
        correction: 'H',
      });

      expect(result).toEqual({ status: 'verified' });
    },
  );
});
