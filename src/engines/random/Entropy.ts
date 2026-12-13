/**
 * Entropy of a drawing process, in bits: log2 of the number of equally likely results
 * (spec § 4.2). Exact for counts far beyond 2^53, which is why the counts are `bigint`.
 */
export function bitsOf(count: bigint): number {
  if (count < 1n) {
    throw new RangeError('A drawing has at least one possible result');
  }
  const bitLength = count.toString(2).length;
  if (bitLength <= 53) {
    return Math.log2(Number(count));
  }
  // Keep the 53 leading bits, the precision of a double, and add back the shift.
  const shift = bitLength - 53;
  return Math.log2(Number(count >> BigInt(shift))) + shift;
}

/** Anything whose number of possible results is known. */
export interface Countable {
  combinations(): bigint;
}

/** Entropy of a policy in bits; `Math.round` it for display (spec § 4.2). */
export function entropyOf(policy: Countable): number {
  return bitsOf(policy.combinations());
}
