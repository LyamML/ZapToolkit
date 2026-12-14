/** The smallest and the largest base `BigInt#toString` writes: digits 0–9, then letters. */
export const MIN_BASE = 2;
export const MAX_BASE = 36;

/** The digits of every base up to 36, in order. */
export const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';

/** The value of a digit character, in either case; `undefined` for anything else. */
export function digitValue(char: string): number | undefined {
  const value = DIGITS.indexOf(char.toLowerCase());
  return value < 0 || char.length !== 1 ? undefined : value;
}

/** A base brought to a whole number the engine accepts, or a `RangeError`. */
export function assertBase(base: number): number {
  if (!Number.isInteger(base) || base < MIN_BASE || base > MAX_BASE) {
    throw new RangeError(
      `A base is a whole number from ${String(MIN_BASE)} to ${String(MAX_BASE)}`,
    );
  }
  return base;
}
