import { RandomError } from './RandomError';
import type { RandomSource } from './RandomSource';

/** The signature of `crypto.getRandomValues`, narrowed to what the source uses. */
export type FillRandom = (array: Uint32Array<ArrayBuffer>) => unknown;

const BLOCK = 256;

/**
 * `RandomSource` backed by the Web Crypto CSPRNG. Values are drawn by blocks of 256
 * to limit calls; a used value is overwritten with zero, never handed out twice.
 */
export class CryptoRandomSource implements RandomSource {
  readonly #fill: FillRandom;
  readonly #buffer = new Uint32Array(BLOCK);
  #index = BLOCK;

  constructor(fill: FillRandom) {
    this.#fill = fill;
  }

  /** The source of this browser; `no-crypto` when it has none (spec E1). */
  static fromGlobal(scope: { readonly crypto?: Partial<Crypto> } = globalThis): CryptoRandomSource {
    const crypto = scope.crypto;
    if (typeof crypto?.getRandomValues !== 'function') {
      throw new RandomError('no-crypto', 'crypto.getRandomValues is not available');
    }
    const getRandomValues = crypto.getRandomValues.bind(crypto);
    return new CryptoRandomSource((array) => getRandomValues(array));
  }

  nextUint32(): number {
    if (this.#index === BLOCK) {
      this.#fill(this.#buffer);
      this.#index = 0;
    }
    const value = this.#buffer[this.#index] ?? 0;
    this.#buffer[this.#index] = 0;
    this.#index += 1;
    return value;
  }
}
