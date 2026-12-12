import { CryptoRandomSource } from './CryptoRandomSource';
import { RandomError } from './RandomError';
import { UniformPicker } from './UniformPicker';
import { ConstantSource, ScriptedSource, chiSquared } from './testing';

const MAX = 2 ** 32 - 1;

describe('UniformPicker.below', () => {
  it('rejects a value in the biased zone and draws again', () => {
    // 2^32 mod 3 = 1: the last value, 2^32 - 1, would favour 0.
    const source = new ScriptedSource([MAX, 7]);
    expect(new UniformPicker(source).below(3)).toBe(1);
    expect(source.calls).toBe(2);
  });

  it('keeps the largest value below the biased zone', () => {
    const source = new ScriptedSource([MAX - 1]);
    expect(new UniformPicker(source).below(3)).toBe((MAX - 1) % 3);
  });

  it('returns 0 for n = 1 without drawing', () => {
    const source = new ConstantSource(5);
    expect(new UniformPicker(source).below(1)).toBe(0);
    expect(source.calls).toBe(0);
  });

  it('returns the raw value for n = 2^32', () => {
    expect(new UniformPicker(new ScriptedSource([MAX])).below(2 ** 32)).toBe(MAX);
  });

  it.each([0, -1, 1.5, 2 ** 32 + 1, Number.NaN])('refuses n = %s', (n) => {
    const picker = new UniformPicker(new ConstantSource(0));
    expect(() => picker.below(n)).toThrow(RandomError);
  });

  it('picks an item of a list and refuses an empty one', () => {
    const picker = new UniformPicker(new ScriptedSource([4]));
    expect(picker.pick(['a', 'b', 'c'])).toBe('b');
    expect(() => picker.pick([])).toThrow(RandomError);
  });
});

describe('UniformPicker statistics (true randomness, tolerant thresholds)', () => {
  const picker = new UniformPicker(CryptoRandomSource.fromGlobal());

  function histogram(n: number, draws: number): number[] {
    const counts = new Array<number>(n).fill(0);
    for (let i = 0; i < draws; i++) {
      const value = picker.below(n);
      counts[value] = (counts[value] ?? 0) + 1;
    }
    return counts;
  }

  it('spreads below(10) evenly', () => {
    const counts = histogram(10, 100_000);
    for (const count of counts) {
      expect(count).toBeGreaterThan(9_500);
      expect(count).toBeLessThan(10_500);
    }
    // 9 degrees of freedom, p = 1e-6.
    expect(chiSquared(counts)).toBeLessThan(44.9);
  });

  it('spreads below(7) evenly', () => {
    // 6 degrees of freedom, p = 1e-6.
    expect(chiSquared(histogram(7, 70_000))).toBeLessThan(38.3);
  });

  it('would catch a modulo without rejection (the test can see the flaw)', () => {
    // Random bytes reduced with "% 3": 256 = 3 × 85 + 1, so 0 comes out 86 times in 256.
    const counts = [0, 0, 0];
    const bytes = new Uint8Array(60_000);
    for (let round = 0; round < 100; round++) {
      crypto.getRandomValues(bytes);
      for (const byte of bytes) {
        const value = byte % 3;
        counts[value] = (counts[value] ?? 0) + 1;
      }
    }
    // 6 million draws: the statistic lands near 180, far above the thresholds used above.
    expect(chiSquared(counts)).toBeGreaterThan(38.3);
  });
});
