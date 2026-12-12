import {
  AffineUnit,
  LinearUnit,
  ReciprocalUnit,
  type Ratio,
  type Unit,
  type UnitError,
} from './Unit';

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

/** The significant digits kept (spec 2.5): a constant is rounded to them, float noise goes. */
const DIGITS = 12;

function round(value: number): number {
  const rounded = Number(value.toPrecision(DIGITS));
  return rounded === 0 ? 0 : rounded;
}

/** How many significant digits a constant takes once written: 32 → 2, 17.7777… → 12. */
function digitsOf(value: number): number {
  if (value === 0) return 0;
  const mantissa =
    Math.abs(value)
      .toExponential(DIGITS - 1)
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
  if (ratio.num === ratio.den) return { kind: 'shift', offset: round(from.offset - to.offset) };
  const before = round(from.offset - to.offset / factor);
  const after = round(from.offset * factor - to.offset);
  const simpler =
    digitsOf(before) !== digitsOf(after)
      ? digitsOf(before) < digitsOf(after)
      : Math.abs(before) <= Math.abs(after);
  return simpler
    ? { kind: 'shift-scale', offset: before, ratio }
    : { kind: 'scale-shift', ratio, offset: after };
}

function apply(formula: Formula, value: number): number {
  switch (formula.kind) {
    case 'scale':
      return value * formula.factor;
    case 'inverse':
      return formula.numerator / value;
    case 'shift':
      return snap(value + formula.offset, value, formula.offset);
    case 'shift-scale': {
      const shifted = snap(value + formula.offset, value, formula.offset);
      return (shifted * formula.ratio.num) / formula.ratio.den;
    }
    case 'scale-shift': {
      const scaled = (value * formula.ratio.num) / formula.ratio.den;
      return snap(scaled + formula.offset, scaled, formula.offset);
    }
  }
}

/** A sum that cancels out is 0, not the float noise left over (32 °F is 0 °C). */
function snap(sum: number, a: number, b: number): number {
  return Math.abs(sum) <= (Math.abs(a) + Math.abs(b)) * 1e-13 ? 0 : sum;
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
