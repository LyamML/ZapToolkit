import type { Color } from './Color';
import { fromOklch, toOklch } from './Oklch';

const SAMPLES = 400;
const REFINEMENTS = 24;

/**
 * The colour closest to `color` in OKLCH lightness, with the same chroma (lowered if the sRGB
 * gamut asks for it), hue and alpha, for which `passes` holds. Undefined when no lightness does.
 */
export function nearestByLightness(
  color: Color,
  passes: (candidate: Color) => boolean,
): Color | undefined {
  const origin = toOklch(color);
  const at = (lightness: number): Color =>
    fromOklch({ l: lightness, c: origin.c, h: origin.h }, color.alpha);

  let best: number | undefined;
  for (let step = 0; step <= SAMPLES; step++) {
    const lightness = step / SAMPLES;
    const closer = best === undefined || Math.abs(lightness - origin.l) < Math.abs(best - origin.l);
    if (closer && passes(at(lightness))) best = lightness;
  }
  if (best === undefined) return undefined;

  // The sample is on the passing side of the limit; the limit lies within a step towards the
  // original colour.
  const toward = best < origin.l ? 1 : -1;
  let [passing, failing] = [best, best + (toward * 1) / SAMPLES];
  for (let step = 0; step < REFINEMENTS; step++) {
    const middle = (passing + failing) / 2;
    if (passes(at(middle))) passing = middle;
    else failing = middle;
  }
  return at(passing);
}
