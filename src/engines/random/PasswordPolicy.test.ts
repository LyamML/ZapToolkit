import { AMBIGUOUS, CHAR_KINDS, kindOf } from './CharacterSet';
import { bitsOf, entropyOf } from './Entropy';
import { DEFAULT_PASSWORD_OPTIONS, PasswordPolicy, type PasswordOptions } from './PasswordPolicy';

function policy(options: Partial<PasswordOptions> = {}): PasswordPolicy {
  return new PasswordPolicy({ ...DEFAULT_PASSWORD_OPTIONS, ...options });
}

describe('PasswordPolicy', () => {
  it('uses 16 characters of 4 kinds over 87 characters by default', () => {
    const defaults = new PasswordPolicy();
    expect(defaults.length).toBe(16);
    expect(defaults.kinds).toEqual(CHAR_KINDS);
    expect(defaults.alphabet()).toHaveLength(87);
    expect(defaults.issues()).toEqual([]);
  });

  it('drops ambiguous and excluded characters', () => {
    expect(policy({ avoidAmbiguous: true }).alphabet()).toHaveLength(82);
    const alphabet = policy({ avoidAmbiguous: true, exclude: 'xyz' }).alphabet();
    for (const char of Array.from(`${AMBIGUOUS}xyz`)) {
      expect(alphabet).not.toContain(char);
    }
  });

  it('keeps kinds in their fixed order, each once', () => {
    expect(policy({ kinds: ['digit', 'lower', 'digit'] }).kinds).toEqual(['lower', 'digit']);
  });

  it('cleans the custom fields', () => {
    const custom = policy({ symbols: '@ #\u200b@', exclude: 'a\nb' });
    expect(custom.symbols).toBe('@#');
    expect(custom.exclude).toBe('ab');
  });

  it.each([3, 129, 0, 2.5, Number.NaN])('refuses a length of %s', (length) => {
    expect(policy({ length, kinds: ['lower'] }).issues()).toContainEqual({
      code: 'length-out-of-range',
    });
  });

  it('refuses no kind, and fewer characters than kinds', () => {
    expect(policy({ kinds: [] }).issues()).toEqual([{ code: 'no-kind' }]);
    expect(policy({ length: 3 }).issues()).toContainEqual({ code: 'too-short', needed: 4 });
  });

  it('names the kind left without characters (spec E4)', () => {
    expect(policy({ symbols: '' }).issues()).toEqual([{ code: 'kind-empty', kind: 'symbol' }]);
    const lowerOnly = policy({ kinds: ['lower'], exclude: 'abcdefghijklmnopqrstuvwxyz' });
    expect(lowerOnly.issues()).toEqual([{ code: 'kind-empty', kind: 'lower' }]);
    expect(lowerOnly.alphabet()).toEqual([]);
  });
});

describe('PasswordPolicy entropy (spec § 6)', () => {
  it.each([
    [{}, 102.8],
    [{ length: 12 }, 76.9],
    [{ length: 20 }, 128.7],
    [{ length: 8, kinds: ['digit'] as const }, 26.6],
    [{ avoidAmbiguous: true }, 101.4],
    [{ avoidAmbiguous: true, length: 12 }, 75.7],
  ])('%o gives %s bits', (options, bits) => {
    expect(entropyOf(policy(options))).toBeCloseTo(bits, 1);
  });

  it('matches an exhaustive count on a small case', () => {
    // Alphabet of 4 (2 lower, 1 digit, 1 symbol), length 3, every kind required.
    const small = policy({
      length: 3,
      kinds: ['lower', 'digit', 'symbol'],
      symbols: '#',
      exclude: 'cdefghijklmnopqrstuvwxyz123456789',
    });
    const alphabet = small.alphabet();
    expect(alphabet).toEqual(['a', 'b', '0', '#']);
    let count = 0;
    for (const a of alphabet)
      for (const b of alphabet)
        for (const c of alphabet) {
          const kinds = new Set([a, b, c].map(kindOf));
          if (kinds.size === 3) count += 1;
        }
    expect(small.combinations()).toBe(BigInt(count));
  });

  it('computes log2 of huge counts', () => {
    expect(bitsOf(2n ** 600n)).toBeCloseTo(600, 9);
    expect(bitsOf(3n ** 400n)).toBeCloseTo(400 * Math.log2(3), 6);
    expect(bitsOf(1n)).toBe(0);
    expect(() => bitsOf(0n)).toThrow(RangeError);
  });
});
