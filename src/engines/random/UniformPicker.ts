import { RandomError } from './RandomError';
import type { RandomSource } from './RandomSource';

const RANGE = 2 ** 32;

/**
 * Draws integers in [0, n) with no modulo bias, by rejection (spec § 4.2): a 32-bit value
 * at or above the largest multiple of n is drawn again, so every result is equally likely.
 */
export class UniformPicker {
  readonly #source: RandomSource;

  constructor(source: RandomSource) {
    this.#source = source;
  }

  /** An integer in [0, n), for n from 1 to 2³². */
  below(n: number): number {
    if (!Number.isInteger(n) || n < 1 || n > RANGE) {
      throw new RandomError(
        'out-of-range',
        `below(${String(n)}): n must be an integer in [1, 2^32]`,
      );
    }
    if (n === 1) {
      return 0;
    }
    const limit = RANGE - (RANGE % n);
    for (;;) {
      const value = this.#source.nextUint32();
      if (value < limit) {
        return value % n;
      }
    }
  }

  /**
   * An integer in [0, n) for any positive n. Above 2³², it joins as many 32-bit words as
   * the bits of n - 1 need, keeps only those bits, and draws again at or above n: at worst
   * one draw in two is rejected, and every result keeps the same chance.
   */
  belowBig(n: bigint): bigint {
    if (n < 1n) {
      throw new RandomError('out-of-range', `belowBig(${String(n)}): n must be at least 1`);
    }
    if (n <= BigInt(RANGE)) {
      return BigInt(this.below(Number(n)));
    }
    const bits = (n - 1n).toString(2).length;
    const words = Math.ceil(bits / 32);
    const topShift = 32 * words - bits;
    for (;;) {
      let value = BigInt(this.#source.nextUint32() >>> topShift);
      for (let word = 1; word < words; word++) {
        value = (value << 32n) | BigInt(this.#source.nextUint32());
      }
      if (value < n) {
        return value;
      }
    }
  }

  /** One item of a non-empty list, each with the same chance. */
  pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new RandomError('out-of-range', 'pick() needs at least one item');
    }
    return items[this.below(items.length)] as T;
  }
}
