import type { ImageSize } from './ImageSignature';

export interface ScaledSize extends ImageSize {
  /** Factor from the original size to this one, 1 or less. */
  readonly scale: number;
}

/** Sizes an image down so that its longer side fits; never enlarges it. */
export const ImageScale = {
  fit(size: ImageSize, maxSide: number): ScaledSize {
    const scale = Math.min(1, maxSide / Math.max(size.width, size.height));
    return {
      width: Math.max(1, Math.round(size.width * scale)),
      height: Math.max(1, Math.round(size.height * scale)),
      scale,
    };
  },
};
