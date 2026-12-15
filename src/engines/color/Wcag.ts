import type { Color } from './Color';

/** The linear light of an sRGB channel from 0 to 255 (WCAG 2.x, "relative luminance"). */
function linear(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

/** The relative luminance of an opaque colour, from 0 (black) to 1 (white), as WCAG 2.x defines it. */
export function relativeLuminance(color: Color): number {
  return 0.2126 * linear(color.r) + 0.7152 * linear(color.g) + 0.0722 * linear(color.b);
}

/** The WCAG contrast ratio of two opaque colours, from 1 to 21, whichever is the lighter. */
export function contrastRatio(a: Color, b: Color): number {
  const [first, second] = [relativeLuminance(a), relativeLuminance(b)];
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

export const WCAG_LEVELS = ['aa-normal', 'aa-large', 'aaa-normal', 'aaa-large', 'ui'] as const;
export type WcagLevel = (typeof WCAG_LEVELS)[number];

/** The ratios success criteria 1.4.3, 1.4.6 and 1.4.11 ask for. */
export const WCAG_RATIOS: Readonly<Record<WcagLevel, number>> = {
  'aa-normal': 4.5,
  'aa-large': 3,
  'aaa-normal': 7,
  'aaa-large': 4.5,
  ui: 3,
};

/** A ratio cut to two decimals, never rounded up: 4.499 reads 4.49, and does not reach 4.5. */
export function cutRatio(ratio: number): number {
  return Math.floor(ratio * 100 + 1e-9) / 100;
}
