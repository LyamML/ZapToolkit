import {
  AffineUnit,
  LinearUnit,
  ReciprocalUnit,
  type Ratio,
  type Unit,
  type UnitError,
} from './Unit';
import { SIGNIFICANT_DIGITS, toSignificant } from './precision';

export type ConversionError = UnitError | 'too-large' | 'too-small';

export type Conversion =
  | { readonly ok: true; readonly value: number }
  | { readonly ok: false; readonly error: ConversionError };

/**
 * How the value in the arrival unit is worked out from the value in the departure unit
 * (spec 2.5). The converter uses it too, so what the page shows is what it computes.
 * - `scale`: to = from × factor
 * - `shift`: to = from + offset
 * - `shift-scale`: to = (from + offset) × ratio
 * - `scale-shift`: to = from × ratio + offset
 * - `inverse`: to = numerator ÷ from
 */
export type Formula =
  | { readonly kind: 'scale'; readonly factor: number }
  | { readonly kind: 'shift'; readonly offset: number }
  | { readonly kind: 'shift-scale'; readonly offset: number; readonly ratio: Ratio }
  | { readonly kind: 'scale-shift'; readonly ratio: Ratio; readonly offset: number }
  | { readonly kind: 'inverse'; readonly numerator: number };

/** How many units in the last place a cancelling sum may keep as noise (spec 2.5). */
const NOISE_ULPS = 4;

/** How many significant digits a constant takes once written: 32 → 2, 17.7777… → 12. */
function digitsOf(value: number): number {
  if (value === 0) return 0;
  const mantissa =
    Math.abs(value)
      .toExponential(SIGNIFICANT_DIGITS - 1)
      .split('e')[0] ?? '';
  let digits = mantissa.replace('.', '');
  while (digits.endsWith('0')) digits = digits.slice(0, -1);
  return digits.length;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function ratioOf(num: number, den: number): Ratio {
  const divisor = gcd(num, den);
  return { num: num / divisor, den: den / divisor };
}

/** The simpler of the two ways to write an affine conversion: « (°F - 32) × 5 ⁄ 9 ». */
function affineFormula(from: AffineUnit, to: AffineUnit): Formula {
  const ratio = ratioOf(from.scale.num * to.scale.den, from.scale.den * to.scale.num);
  const factor = ratio.num / ratio.den;
  if (ratio.num === ratio.den)
    return { kind: 'shift', offset: toSignificant(from.offset - to.offset) };
  const before = toSignificant(from.offset - to.offset / factor);
  const after = toSignificant(from.offset * factor - to.offset);
  const simpler =
    digitsOf(before) !== digitsOf(after)
      ? digitsOf(before) < digitsOf(after)
      : Math.abs(before) <= Math.abs(after);
  return simpler
    ? { kind: 'shift-scale', offset: before, ratio }
    : { kind: 'scale-shift', ratio, offset: after };
}

/** The value the formula gives: the only way the tool computes a conversion. */
function apply(formula: Formula, value: number): number {
  switch (formula.kind) {
    case 'scale':
      return value * formula.factor;
    case 'inverse':
      return formula.numerator / value;
    case 'shift':
      return add(value, formula.offset);
    case 'shift-scale':
      return times(add(value, formula.offset), formula.ratio);
    case 'scale-shift':
      return add(times(value, formula.ratio), formula.offset);
  }
}

/** `value × num ⁄ den`, dividing first when multiplying first would overflow. */
function times(value: number, ratio: Ratio): number {
  const product = value * ratio.num;
  return Number.isFinite(product) ? product / ratio.den : (value / ratio.den) * ratio.num;
}

/**
 * A sum, where only the rounding noise of a sum that cancels out becomes 0 (32 °F is 0 °C):
 * a few units in the last place of the larger term, no more. A sum that is not finite stays.
 */
function add(a: number, b: number): number {
  const sum = a + b;
  if (!Number.isFinite(sum)) return sum;
  const noise = NOISE_ULPS * Number.EPSILON * Math.max(Math.abs(a), Math.abs(b));
  return Math.abs(sum) <= noise ? 0 : sum;
}

/** Converts a value between two units of the same category (spec 2, 6). */
export const UnitConverter = {
  formula(from: Unit, to: Unit): Formula {
    if (from instanceof AffineUnit && to instanceof AffineUnit) return affineFormula(from, to);
    if (from instanceof LinearUnit && to instanceof LinearUnit) {
      return { kind: 'scale', factor: from.factor / to.factor };
    }
    if (from instanceof ReciprocalUnit && to instanceof ReciprocalUnit) {
      return { kind: 'scale', factor: to.numerator / from.numerator };
    }
    if (from instanceof ReciprocalUnit && to instanceof LinearUnit) {
      return { kind: 'inverse', numerator: from.numerator / to.factor };
    }
    if (from instanceof LinearUnit && to instanceof ReciprocalUnit) {
      return { kind: 'inverse', numerator: to.numerator / from.factor };
    }
    throw new TypeError(`${from.id} and ${to.id} do not measure the same thing`);
  },

  convert(value: number, from: Unit, to: Unit): Conversion {
    const refused = from.check(value);
    if (refused !== undefined) return { ok: false, error: refused };
    const formula = UnitConverter.formula(from, to);
    const result = apply(formula, value);
    if (!Number.isFinite(result)) return { ok: false, error: 'too-large' };
    const affine = formula.kind !== 'scale' && formula.kind !== 'inverse';
    if (result === 0 && value !== 0 && !affine) return { ok: false, error: 'too-small' };
    return { ok: true, value: result === 0 ? 0 : result };
  },
};
