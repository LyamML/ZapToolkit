import { CryptoRandomSource } from './CryptoRandomSource';
import { RandomError } from './RandomError';

describe('CryptoRandomSource', () => {
  it('fills a block of 256 values at once and hands each out once', () => {
    let fills = 0;
    const source = new CryptoRandomSource((array) => {
      fills += 1;
      array.forEach((_, index) => (array[index] = index + fills * 1000));
    });
    const first = Array.from({ length: 256 }, () => source.nextUint32());
    expect(fills).toBe(1);
    expect(first[0]).toBe(1000);
    expect(first[255]).toBe(1255);
    expect(source.nextUint32()).toBe(2000);
    expect(fills).toBe(2);
  });

  it('wraps the browser crypto', () => {
    const source = CryptoRandomSource.fromGlobal();
    const values = new Set(Array.from({ length: 1000 }, () => source.nextUint32()));
    expect(values.size).toBeGreaterThan(990);
    for (const value of values) {
      expect(Number.isInteger(value) && value >= 0 && value < 2 ** 32).toBe(true);
    }
  });

  it('refuses to work without crypto.getRandomValues (spec E1), Math.random untouched', () => {
    const spy = vi.spyOn(Math, 'random');
    expect(() => CryptoRandomSource.fromGlobal({})).toThrow(
      expect.objectContaining({ code: 'no-crypto' }) as RandomError,
    );
    expect(() => CryptoRandomSource.fromGlobal({ crypto: {} })).toThrow(RandomError);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
