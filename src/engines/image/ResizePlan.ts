import type { SizeRule } from './EncodeSettings';
import type { ImageSize } from './ImageSignature';

/** A rectangle of the source image, in its pixels. */
export interface CropBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** How to draw the result: which part of the source, at which size. */
export interface DrawPlan extends ImageSize {
  readonly crop: CropBox;
}

export interface PlanOptions {
  /** Only a vector drawing (SVG) may be drawn bigger than it is. */
  readonly enlarge: boolean;
  /** No side of the result goes past this (8 192 px, D-050). */
  readonly maxSide: number;
  /** Nor its area past this (50 Mpx): an 8 192 px square would weigh 268 MB of pixels. */
  readonly maxPixels: number;
}

const whole = (value: number): number => Math.max(1, Math.round(value));

function scaled(size: ImageSize, factor: number): ImageSize {
  return { width: whole(size.width * factor), height: whole(size.height * factor) };
}

/** The largest box of the `target` proportions in the middle of `source`. */
function centredCrop(source: ImageSize, target: ImageSize): CropBox {
  const ratio = target.width / target.height;
  const width = Math.min(source.width, source.height * ratio);
  const height = width / ratio;
  return {
    x: (source.width - width) / 2,
    y: (source.height - height) / 2,
    width,
    height,
  };
}

/** The factor of a rule, before the "never enlarge", "8 192 px" and "50 Mpx" limits. */
function factorOf(source: ImageSize, rule: SizeRule): number {
  switch (rule.kind) {
    case 'original':
      return 1;
    case 'longest':
      return rule.side / Math.max(source.width, source.height);
    case 'percent':
      return rule.percent / 100;
    case 'exact':
      return Math.min(rule.width / source.width, rule.height / source.height);
  }
}

/**
 * Turns a size rule into a drawing plan (spec A5): the longest side, a percentage, or an exact
 * size, either fitted inside (lock closed) or cropped in the middle (lock open). The image is
 * never stretched, and never enlarged unless it is vector.
 */
export const ResizePlan = {
  plan(source: ImageSize, rule: SizeRule, options: PlanOptions): DrawPlan {
    const full: CropBox = { x: 0, y: 0, width: source.width, height: source.height };
    let crop = full;
    let size: ImageSize;
    if (rule.kind === 'exact' && !rule.keepRatio) {
      const target = { width: whole(rule.width), height: whole(rule.height) };
      crop = centredCrop(source, target);
      const factor = options.enlarge ? 1 : Math.min(1, crop.width / target.width);
      size = scaled(target, factor);
    } else {
      const factor = factorOf(source, rule);
      size = scaled(source, options.enlarge ? factor : Math.min(1, factor));
    }
    const longest = Math.max(size.width, size.height);
    if (longest > options.maxSide) {
      size = scaled(size, options.maxSide / longest);
    }
    if (size.width * size.height > options.maxPixels) {
      // Rounded down, so that rounding never takes the area back over the limit.
      const factor = Math.sqrt(options.maxPixels / (size.width * size.height));
      size = {
        width: Math.max(1, Math.floor(size.width * factor)),
        height: Math.max(1, Math.floor(size.height * factor)),
      };
    }
    return { ...size, crop };
  },

  /** Whether the plan gives another image than the source: cropped, or another size. */
  changesSize(source: ImageSize, plan: DrawPlan): boolean {
    return (
      plan.width !== source.width ||
      plan.height !== source.height ||
      plan.crop.width !== source.width ||
      plan.crop.height !== source.height
    );
  },

  /**
   * The sizes to go through when shrinking a lot: halves first, then the target. Drawing a
   * large image straight down to a small size skips pixels (stair steps, moiré); halving
   * keeps every pixel counted.
   */
  steps(from: ImageSize, to: ImageSize): ImageSize[] {
    const steps: ImageSize[] = [];
    let current = from;
    while (current.width / 2 >= to.width && current.height / 2 >= to.height) {
      current = { width: Math.round(current.width / 2), height: Math.round(current.height / 2) };
      if (current.width === to.width && current.height === to.height) {
        break;
      }
      steps.push(current);
    }
    steps.push({ width: to.width, height: to.height });
    return steps;
  },
};
