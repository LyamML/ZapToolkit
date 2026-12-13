import type { RandomSource } from './RandomSource';

/** A source that hands out fixed values, for tests that need to steer the drawing. */
export class ScriptedSource implements RandomSource {
  readonly #values: number[];
  calls = 0;

  constructor(values: readonly number[]) {
    this.#values = [...values];
  }

  nextUint32(): number {
    const value = this.#values[this.calls];
    if (value === undefined) {
      throw new Error('ScriptedSource ran out of values');
    }
    this.calls += 1;
    return value;
  }
}

/** A source that repeats one value forever. */
export class ConstantSource implements RandomSource {
  readonly #value: number;
  calls = 0;

  constructor(value: number) {
    this.#value = value;
  }

  nextUint32(): number {
    this.calls += 1;
    return this.#value;
  }
}

/** Pearson's chi-squared statistic of observed counts against a uniform expectation. */
export function chiSquared(counts: readonly number[]): number {
  const total = counts.reduce((sum, count) => sum + count, 0);
  const expected = total / counts.length;
  return counts.reduce((sum, count) => sum + (count - expected) ** 2 / expected, 0);
}
