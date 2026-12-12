/** The significant digits kept and shown (spec 2.5): float noise beyond them goes. */
export const SIGNIFICANT_DIGITS = 12;

/** The value rounded to its significant digits; `-0` becomes `0`. */
export function toSignificant(value: number): number {
  const rounded = Number(value.toPrecision(SIGNIFICANT_DIGITS));
  return rounded === 0 ? 0 : rounded;
}
