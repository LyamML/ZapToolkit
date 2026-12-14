/**
 * How many IDs of `bits` random bits can be made before the chance that two are the same
 * reaches `probability`, by the birthday bound: n ≈ √(2 · 2^bits · ln(1 / (1 − p))).
 * Computed in powers of two so that 1,024 bits do not overflow.
 */
export function idsBeforeCollision(bits: number, probability = 0.01): number {
  if (bits <= 0) return 1;
  return Math.sqrt(2 * Math.log(1 / (1 - probability))) * 2 ** (bits / 2);
}
