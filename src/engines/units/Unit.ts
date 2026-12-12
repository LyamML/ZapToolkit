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
 * A unit of a category: how a value in this unit is written in the base unit of its
 * category, and back. Subclasses say how (spec 6).
 */
export abstract class Unit {
  constructor(
    readonly id: string,
    readonly name: UnitText,
    readonly symbol: UnitText,
  ) {}

  /** The value in the base unit of the category. */
  abstract toBase(value: number): number;

  /** The value in this unit, from the base unit of the category. */
  abstract fromBase(base: number): number;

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

  toBase(value: number): number {
    return value * this.factor;
  }

  fromBase(base: number): number {
    return base / this.factor;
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

  toBase(value: number): number {
    return ((value + this.offset) * this.scale.num) / this.scale.den;
  }

  fromBase(base: number): number {
    return (base * this.scale.den) / this.scale.num - this.offset;
  }

  check(value: number): UnitError | undefined {
    return this.toBase(value) < 0 ? 'below-absolute-zero' : undefined;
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

  toBase(value: number): number {
    return this.numerator / value;
  }

  fromBase(base: number): number {
    return this.numerator / base;
  }

  check(value: number): UnitError | undefined {
    return value > 0 ? undefined : 'not-positive';
  }
}
