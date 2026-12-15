import { Color } from './Color';

/** A colour as OKLCH: perceptual lightness 0-1, chroma (about 0-0.4) and hue in degrees. */
export interface Oklch {
  readonly l: number;
  readonly c: number;
  readonly h: number;
}

/** How far a linear channel may stray out of 0-1 and still count as inside the sRGB gamut. */
const GAMUT_MARGIN = 1e-4;
const CHROMA_STEPS = 24;

function toLinear(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function fromLinear(value: number): number {
  const clipped = Math.min(1, Math.max(0, value));
  return 255 * (clipped <= 0.0031308 ? 12.92 * clipped : 1.055 * clipped ** (1 / 2.4) - 0.055);
}

/** The OKLCH values of a colour (Björn Ottosson's OKLab, 2020); its alpha is ignored. */
export function toOklch(color: Color): Oklch {
  const [r, g, b] = [toLinear(color.r), toLinear(color.g), toLinear(color.b)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const hue = (Math.atan2(bb, a) * 180) / Math.PI;
  return { l: lightness, c: Math.hypot(a, bb), h: (hue + 360) % 360 };
}

/** The linear sRGB channels of an OKLCH colour, possibly out of 0-1. */
function linearChannels({ l, c, h }: Oklch): readonly [number, number, number] {
  const radians = (h * Math.PI) / 180;
  const [a, b] = [c * Math.cos(radians), c * Math.sin(radians)];
  const lms = [
    (l + 0.3963377774 * a + 0.2158037573 * b) ** 3,
    (l - 0.1055613458 * a - 0.0638541728 * b) ** 3,
    (l - 0.0894841775 * a - 1.291485548 * b) ** 3,
  ] as const;
  return [
    4.0767416621 * lms[0] - 3.3077115913 * lms[1] + 0.2309699292 * lms[2],
    -1.2684380046 * lms[0] + 2.6097574011 * lms[1] - 0.3413193965 * lms[2],
    -0.0041960863 * lms[0] - 0.7034186147 * lms[1] + 1.707614701 * lms[2],
  ];
}

function inGamut(oklch: Oklch): boolean {
  return linearChannels(oklch).every(
    (channel) => channel >= -GAMUT_MARGIN && channel <= 1 + GAMUT_MARGIN,
  );
}

/**
 * The sRGB colour of OKLCH values. When they lie outside the sRGB gamut, the chroma is lowered
 * until they fit, so that lightness and hue are kept.
 */
export function fromOklch(oklch: Oklch, alpha = 1): Color {
  let fitted = oklch;
  if (!inGamut(oklch)) {
    let [low, high] = [0, oklch.c];
    for (let step = 0; step < CHROMA_STEPS; step++) {
      const middle = (low + high) / 2;
      if (inGamut({ ...oklch, c: middle })) low = middle;
      else high = middle;
    }
    fitted = { ...oklch, c: low };
  }
  const [r, g, b] = linearChannels(fitted).map(fromLinear) as [number, number, number];
  return new Color(r, g, b, alpha);
}
