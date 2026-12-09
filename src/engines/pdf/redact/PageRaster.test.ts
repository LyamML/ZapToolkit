import {
  DEFAULT_RASTER_LIMITS,
  inkOutside,
  MIN_DPI,
  paintZones,
  pixelBox,
  rasterArea,
  rasterScale,
  rasterSize,
  zonesAreBlack,
  type PageRaster,
} from './PageRaster';

/** A white raster of a page `(x0, y0)–(x1, y1)` at `scale` pixels per point, y downwards. */
function white(width: number, height: number, scale = 1, x0 = 0, y1 = height): PageRaster {
  const w = Math.round(width * scale);
  const h = Math.round(height * scale);
  return {
    width: w,
    height: h,
    rgba: new Uint8ClampedArray(w * h * 4).fill(255),
    transform: [scale, 0, 0, -scale, -x0 * scale, y1 * scale],
    dpi: scale * 72,
  };
}

function pixel(raster: PageRaster, x: number, y: number): number[] {
  const at = (y * raster.width + x) * 4;
  return Array.from(raster.rgba.slice(at, at + 4));
}

describe('PageRaster', () => {
  describe('inkOutside', () => {
    it('tells a drawn page from a blank one, ignoring what the zones cover', () => {
      const raster = white(10, 10);
      const zone = { x0: 0, y0: 5, x1: 10, y1: 10 };
      expect(inkOutside(raster, [zone])).toBe(false);
      raster.rgba.fill(0, 0, 4);
      expect(inkOutside(raster, [zone])).toBe(false);
      raster.rgba.fill(200, 4 * 90, 4 * 91);
      expect(inkOutside(raster, [zone])).toBe(true);
    });
  });

  describe('rasterSize', () => {
    it('gives the pixel size of a page, rounded, within the ceilings', () => {
      const size = rasterSize(595, 842, DEFAULT_RASTER_LIMITS);
      expect(size).toEqual({ width: 1653, height: 2339, scale: 200 / 72 });
    });

    it('refuses a size the rounding would push past the pixel ceiling', () => {
      // 3 x 3 points at 1 pixel per point would round to 9 pixels; the ceiling is 8.
      expect(rasterSize(2.5, 2.5, { dpi: 72, maxPixels: 8, maxSide: 100 })).toBeUndefined();
      expect(rasterSize(0, 1, DEFAULT_RASTER_LIMITS)).toBeUndefined();
    });
  });

  describe('rasterScale', () => {
    it('draws an A4 page at 200 dpi', () => {
      const scale = rasterScale(595, 842, DEFAULT_RASTER_LIMITS) ?? 0;
      expect(scale * 72).toBeCloseTo(200);
    });

    it('lowers the resolution of a giant page under the pixel ceiling (E5)', () => {
      const scale = rasterScale(14_400, 14_400, DEFAULT_RASTER_LIMITS) ?? 0;
      expect(14_400 * scale * 14_400 * scale).toBeLessThanOrEqual(16_000_001);
      expect(scale * 72).toBeLessThan(200);
    });

    it('keeps 200 dpi up to A2, with a ceiling of about 16 Mpx (a canvas and its pixels)', () => {
      expect((rasterScale(842, 1191, DEFAULT_RASTER_LIMITS) ?? 0) * 72).toBeCloseTo(200);
      expect(DEFAULT_RASTER_LIMITS.maxPixels).toBeLessThanOrEqual(16_000_000);
      expect((rasterScale(1684, 2384, DEFAULT_RASTER_LIMITS) ?? 0) * 72).toBeLessThan(200);
    });

    it('keeps the longest side under what a canvas accepts', () => {
      const scale = rasterScale(14_400, 100, DEFAULT_RASTER_LIMITS) ?? 0;
      expect(14_400 * scale).toBeLessThanOrEqual(16_384);
    });

    it('refuses a page that would be unreadable, or has no size', () => {
      const limits = { dpi: 200, maxPixels: 100, maxSide: 16_384 };
      expect(rasterScale(595, 842, limits)).toBeUndefined();
      expect(rasterScale(0, 842, DEFAULT_RASTER_LIMITS)).toBeUndefined();
      expect(rasterScale(Number.POSITIVE_INFINITY, 1, DEFAULT_RASTER_LIMITS)).toBeUndefined();
      expect(MIN_DPI).toBeGreaterThan(0);
    });
  });

  it('maps a rectangle of the page to the pixels it touches, rounded outwards', () => {
    const raster = white(100, 100, 2);
    expect(pixelBox(raster, { x0: 10.2, y0: 80, x1: 20, y1: 90.1 })).toEqual({
      left: 20,
      top: 19,
      right: 40,
      bottom: 40,
    });
    expect(pixelBox(raster, { x0: -10, y0: -10, x1: 500, y1: 500 })).toEqual({
      left: 0,
      top: 0,
      right: 200,
      bottom: 200,
    });
  });

  it('burns the zones in opaque black and leaves the rest alone', () => {
    const raster = white(100, 100);
    paintZones(raster, [{ x0: 10, y0: 10, x1: 20, y1: 20 }]);
    // y = 15 in PDF space is row 85 from the top.
    expect(pixel(raster, 15, 85)).toEqual([0, 0, 0, 255]);
    expect(pixel(raster, 50, 50)).toEqual([255, 255, 255, 255]);
  });

  it('gives back the page area the pixels cover, crop box offset included', () => {
    const raster = white(100, 50, 2, 30, 80);
    expect(rasterArea(raster)).toEqual({ x0: 30, y0: 30, x1: 130, y1: 80 });
  });

  describe('zonesAreBlack', () => {
    it('accepts burnt zones and refuses others', () => {
      const raster = white(100, 100);
      const zone = { x0: 10, y0: 10, x1: 20, y1: 20 };
      expect(zonesAreBlack(raster, raster.rgba, 4, [zone])).toBe(false);
      paintZones(raster, [zone]);
      expect(zonesAreBlack(raster, raster.rgba, 4, [zone])).toBe(true);
    });

    it('allows the noise of a JPEG, under a luminance of 8', () => {
      const raster = white(10, 10);
      const grey = new Uint8Array(100).fill(7);
      expect(zonesAreBlack(raster, grey, 1, [{ x0: 0, y0: 0, x1: 10, y1: 10 }])).toBe(true);
      const rgb = new Uint8Array(300).fill(9);
      expect(zonesAreBlack(raster, rgb, 3, [{ x0: 0, y0: 0, x1: 10, y1: 10 }])).toBe(false);
    });

    it('ignores the part of a zone outside the image, and refuses a turned image', () => {
      const raster = white(10, 10);
      paintZones(raster, [{ x0: 0, y0: 0, x1: 10, y1: 10 }]);
      expect(zonesAreBlack(raster, raster.rgba, 4, [{ x0: -50, y0: -50, x1: 50, y1: 50 }])).toBe(
        true,
      );
      const turned = { ...raster, transform: [0, 1, 1, 0, 0, 0] as const };
      expect(zonesAreBlack(turned, raster.rgba, 4, [{ x0: 0, y0: 0, x1: 1, y1: 1 }])).toBe(false);
    });
  });
});
