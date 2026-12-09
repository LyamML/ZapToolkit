import { apply, type Matrix, type Rect } from '../content/Geometry';
import { REDACT_LIMITS } from './RedactionPlan';

/** How fine a page is drawn, and the ceilings that keep a crafted page from eating memory. */
export interface RasterLimits {
  readonly dpi: number;
  readonly maxPixels: number;
  readonly maxSide: number;
}

export const DEFAULT_RASTER_LIMITS: RasterLimits = {
  dpi: REDACT_LIMITS.dpi,
  maxPixels: REDACT_LIMITS.maxPixels,
  maxSide: REDACT_LIMITS.maxSide,
};

/** Below this, a page would be unreadable: it is refused rather than drawn (E5). */
export const MIN_DPI = 18;

/** A page drawn into pixels: RGBA, rows from the top, and how user space maps onto it. */
export interface PageRaster {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8ClampedArray;
  /** PDF user space (y upwards) to pixels (y downwards). */
  readonly transform: Matrix;
  /** The resolution really used: lower than asked for a page past the ceilings (E5). */
  readonly dpi: number;
}

/** Draws a page of the document being redacted; pdf.js in the worker, a fake in tests. */
export interface PageRasterizer {
  render(page: number, limits: RasterLimits): Promise<PageRaster>;
}

/**
 * Pixels per PDF point for a page of this size (in points, at scale 1): the resolution asked
 * for, lowered so the page fits the pixel and side ceilings (E5). `undefined` when even the
 * lowest readable resolution does not fit.
 */
export function rasterScale(
  width: number,
  height: number,
  limits: RasterLimits,
): number | undefined {
  if (!(width > 0 && height > 0 && Number.isFinite(width) && Number.isFinite(height))) {
    return undefined;
  }
  const scale = Math.min(
    limits.dpi / 72,
    Math.sqrt(limits.maxPixels / (width * height)),
    limits.maxSide / Math.max(width, height),
  );
  return scale * 72 < MIN_DPI ? undefined : scale;
}

/** The size in pixels of a page drawn within the limits, and its scale. */
export interface RasterSize {
  readonly width: number;
  readonly height: number;
  readonly scale: number;
}

/**
 * The pixel size of a page of this size in points, checked against the ceilings before any
 * canvas is made: rounding cannot push it past them. `undefined` when it does not fit.
 */
export function rasterSize(
  width: number,
  height: number,
  limits: RasterLimits,
): RasterSize | undefined {
  const scale = rasterScale(width, height, limits);
  if (scale === undefined) {
    return undefined;
  }
  const pixelsWide = Math.max(1, Math.round(width * scale));
  const pixelsHigh = Math.max(1, Math.round(height * scale));
  const fits =
    pixelsWide * pixelsHigh <= limits.maxPixels &&
    Math.max(pixelsWide, pixelsHigh) <= limits.maxSide;
  return fits ? { width: pixelsWide, height: pixelsHigh, scale } : undefined;
}

/** The pixels a rectangle of user space covers, rounded outwards, clipped to the image. */
export function pixelBox(
  raster: Pick<PageRaster, 'width' | 'height' | 'transform'>,
  rect: Rect,
): { left: number; top: number; right: number; bottom: number } {
  const corners = [
    apply(raster.transform, rect.x0, rect.y0),
    apply(raster.transform, rect.x1, rect.y0),
    apply(raster.transform, rect.x0, rect.y1),
    apply(raster.transform, rect.x1, rect.y1),
  ];
  const xs = corners.map((corner) => corner.x);
  const ys = corners.map((corner) => corner.y);
  return {
    left: Math.max(0, Math.floor(Math.min(...xs))),
    top: Math.max(0, Math.floor(Math.min(...ys))),
    right: Math.min(raster.width, Math.ceil(Math.max(...xs))),
    bottom: Math.min(raster.height, Math.ceil(Math.max(...ys))),
  };
}

/**
 * Burns the zones into the pixels, in opaque black (D-059: black only). Nothing is laid over
 * a vector page: what was under a zone no longer exists anywhere but as black pixels.
 */
export function paintZones(raster: PageRaster, zones: readonly Rect[]): void {
  const { rgba, width } = raster;
  for (const zone of zones) {
    const box = pixelBox(raster, zone);
    for (let y = box.top; y < box.bottom; y += 1) {
      const row = y * width;
      for (let x = box.left; x < box.right; x += 1) {
        const at = (row + x) * 4;
        rgba[at] = 0;
        rgba[at + 1] = 0;
        rgba[at + 2] = 0;
        rgba[at + 3] = 255;
      }
    }
  }
}

/** Lighter than this (0 to 255) counts as paper: the antialiasing of white is not ink. */
export const PAPER_LUMINANCE = 250;

/** Whether anything darker than paper was drawn outside the zones. */
export function inkOutside(raster: PageRaster, zones: readonly Rect[]): boolean {
  const { rgba, width, height } = raster;
  const covered = new Uint8Array(width * height);
  for (const zone of zones) {
    const box = pixelBox(raster, zone);
    for (let y = box.top; y < box.bottom; y += 1) {
      covered.fill(1, y * width + box.left, y * width + box.right);
    }
  }
  for (let pixel = 0; pixel < covered.length; pixel += 1) {
    const at = pixel * 4;
    const luminance =
      0.2126 * (rgba[at] ?? 255) + 0.7152 * (rgba[at + 1] ?? 255) + 0.0722 * (rgba[at + 2] ?? 255);
    if (covered[pixel] === 0 && luminance < PAPER_LUMINANCE) {
      return true;
    }
  }
  return false;
}

/** The user-space rectangle the pixels of a raster cover (where the image goes on the page). */
export function rasterArea(raster: Pick<PageRaster, 'width' | 'height' | 'transform'>): Rect {
  const [a, b, c, d, e, f] = raster.transform;
  const det = a * d - b * c;
  const back = (x: number, y: number): { x: number; y: number } => ({
    x: (d * (x - e) - c * (y - f)) / det,
    y: (a * (y - f) - b * (x - e)) / det,
  });
  const corners = [
    back(0, 0),
    back(raster.width, 0),
    back(0, raster.height),
    back(raster.width, raster.height),
  ];
  const xs = corners.map((corner) => corner.x);
  const ys = corners.map((corner) => corner.y);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

/** A pixel of a zone darker than this counts as black: room for JPEG noise (spec § 6, point 5). */
export const BLACK_LUMINANCE = 8;

function luminance(samples: ArrayLike<number>, at: number, channels: 1 | 3 | 4): number {
  if (channels === 1) {
    return samples[at] ?? 255;
  }
  return (
    0.299 * (samples[at] ?? 255) +
    0.587 * (samples[at + 1] ?? 255) +
    0.114 * (samples[at + 2] ?? 255)
  );
}

/**
 * Whether every pixel whose centre lies in a zone is black, in samples of `channels` bytes per
 * pixel laid out like the raster (rows from the top). An image turned on the page is refused:
 * Zap never writes one.
 */
export function zonesAreBlack(
  raster: Pick<PageRaster, 'width' | 'height' | 'transform'>,
  samples: ArrayLike<number>,
  channels: 1 | 3 | 4,
  zones: readonly Rect[],
): boolean {
  const [a, b, c, d, e, f] = raster.transform;
  if (
    b !== 0 ||
    c !== 0 ||
    a === 0 ||
    d === 0 ||
    samples.length < raster.width * raster.height * channels
  ) {
    return false;
  }
  for (const zone of zones) {
    const box = pixelBox(raster, zone);
    for (let y = box.top; y < box.bottom; y += 1) {
      const pageY = (y + 0.5 - f) / d;
      if (pageY < zone.y0 || pageY > zone.y1) {
        continue;
      }
      for (let x = box.left; x < box.right; x += 1) {
        const pageX = (x + 0.5 - e) / a;
        if (
          pageX >= zone.x0 &&
          pageX <= zone.x1 &&
          luminance(samples, (y * raster.width + x) * channels, channels) >= BLACK_LUMINANCE
        ) {
          return false;
        }
      }
    }
  }
  return true;
}
