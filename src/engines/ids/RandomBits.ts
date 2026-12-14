import type { RandomSource } from '../random/RandomSource';

/** `count` random bytes, four per 32-bit value of the source. */
export function randomBytes(source: RandomSource, count: number): Uint8Array {
  const bytes = new Uint8Array(count);
  for (let i = 0; i < count; i += 4) {
    let word = source.nextUint32();
    for (let j = i; j < Math.min(i + 4, count); j++) {
      bytes[j] = word & 0xff;
      word >>>= 8;
    }
  }
  return bytes;
}

/** A random integer of exactly `bits` bits, every value in [0, 2^bits) equally likely. */
export function randomBigInt(source: RandomSource, bits: number): bigint {
  const words = Math.ceil(bits / 32);
  let value = 0n;
  for (let i = 0; i < words; i++) {
    value = (value << 32n) | BigInt(source.nextUint32());
  }
  return value >> BigInt(words * 32 - bits);
}
