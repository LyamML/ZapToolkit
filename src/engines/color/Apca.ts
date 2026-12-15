import type { Color } from './Color';

/*
 * APCA-W3 0.0.98G-4g, the contrast of the WCAG 3 draft, with its published constants. It is
 * informative only: WCAG 2.x remains the standard to conform to.
 */
const EXPONENT = 2.4;
const RED = 0.2126729;
const GREEN = 0.7151522;
const BLUE = 0.072175;
const NORM_BACKGROUND = 0.56;
const NORM_TEXT = 0.57;
const REVERSE_TEXT = 0.62;
const REVERSE_BACKGROUND = 0.65;
const BLACK_THRESHOLD = 0.022;
const BLACK_CLAMP = 1.414;
const SCALE = 1.14;
const OFFSET = 0.027;
const MIN_DELTA = 0.0005;
const LOW_CLIP = 0.1;

/** The screen luminance APCA works with: a plain 2.4 power, not the WCAG 2 piecewise curve. */
function luminance(color: Color): number {
  const y =
    RED * (color.r / 255) ** EXPONENT +
    GREEN * (color.g / 255) ** EXPONENT +
    BLUE * (color.b / 255) ** EXPONENT;
  return y > BLACK_THRESHOLD ? y : y + (BLACK_THRESHOLD - y) ** BLACK_CLAMP;
}

/**
 * The lightness contrast Lc of a text over a background, both opaque: from about +106
 * (dark text on a light background) to about -108 (light on dark). 0 below the perceptible.
 */
export function apcaContrast(text: Color, background: Color): number {
  const [textY, backgroundY] = [luminance(text), luminance(background)];
  if (Math.abs(backgroundY - textY) < MIN_DELTA) return 0;
  if (backgroundY > textY) {
    const contrast = (backgroundY ** NORM_BACKGROUND - textY ** NORM_TEXT) * SCALE;
    return contrast < LOW_CLIP ? 0 : (contrast - OFFSET) * 100;
  }
  const contrast = (backgroundY ** REVERSE_BACKGROUND - textY ** REVERSE_TEXT) * SCALE;
  return contrast > -LOW_CLIP ? 0 : (contrast + OFFSET) * 100;
}
