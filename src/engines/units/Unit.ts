/** A text in the two languages of the site (English first, D-042). */
export interface UnitText {
  readonly en: string;
  readonly fr: string;
}

/** Why a value cannot be expressed in a unit. */
export type UnitError = 'below-absolute-zero' | 'not-positive';

/** An exact ratio of two integers, kept as such so a formula can show « × 5 ⁄ 9 ». */
export interface Ratio {
  readonly num: number;
  readonly den: number;
}

/**
 * A unit of a category and how it relates to the base unit of its category; the subclasses
 * say how (spec 6). `UnitConverter` turns two of them into the formula it computes with,
 * the one the page shows.
 */
export abstract class Unit {
  constructor(
    readonly id: string,
    readonly name: UnitText,
    readonly symbol: UnitText,
  ) {}

  /** Why the value cannot be expressed in this unit, or nothing if it can. */
  abstract check(value: number): UnitError | undefined;

  toString(): string {
    return this.symbol.en;
  }
}

/** A unit that is a fixed multiple of the base unit: 1 in = 0.0254 m. */
export class LinearUnit extends Unit {
  constructor(
    id: string,
    name: UnitText,
    symbol: UnitText,
    /** The value of one of this unit in the base unit. */
    readonly factor: number,
    /** A fuel economy is a number greater than 0 (E6). */
    private readonly positiveOnly = false,
  ) {
    super(id, name, symbol);
    if (!(factor > 0) || !Number.isFinite(factor)) throw new RangeError(`Bad factor for ${id}`);
  }

  check(value: number): UnitError | undefined {
    return this.positiveOnly && !(value > 0) ? 'not-positive' : undefined;
  }
}

/**
 * A temperature scale: base = (value + offset) × scale, the base being the kelvin. Nothing is
 * below the absolute zero, the base 0 (E3).
 */
export class AffineUnit extends Unit {
  constructor(
    id: string,
    name: UnitText,
    symbol: UnitText,
    readonly scale: Ratio,
    readonly offset: number,
  ) {
    super(id, name, symbol);
  }

  /** The absolute zero in this unit: −273.15 °C, −459.67 °F. */
  get absoluteZero(): number {
    return this.offset === 0 ? 0 : -this.offset;
  }

  check(value: number): UnitError | undefined {
    // The scale is positive: below the absolute zero is below `−offset`, with no product
    // that could overflow.
    return value + this.offset < 0 ? 'below-absolute-zero' : undefined;
  }
}

/** A unit that is the inverse of the base unit: L/100 km = 100 ÷ (km/L). */
export class ReciprocalUnit extends Unit {
  constructor(
    id: string,
    name: UnitText,
    symbol: UnitText,
    readonly numerator: number,
  ) {
    super(id, name, symbol);
  }

  check(value: number): UnitError | undefined {
    return value > 0 ? undefined : 'not-positive';
  }
}
