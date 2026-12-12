import { AMBIGUOUS, CHAR_KINDS, kindOf, type CharKind } from './CharacterSet';
import { CryptoRandomSource } from './CryptoRandomSource';
import { MAX_TRIES, PasswordGenerator } from './PasswordGenerator';
import { DEFAULT_PASSWORD_OPTIONS, PasswordPolicy, type PasswordOptions } from './PasswordPolicy';
import type { RandomError } from './RandomError';
import { UniformPicker } from './UniformPicker';
import { ConstantSource, chiSquared } from './testing';

const generator = new PasswordGenerator(new UniformPicker(CryptoRandomSource.fromGlobal()));

function policy(options: Partial<PasswordOptions> = {}): PasswordPolicy {
  return new PasswordPolicy({ ...DEFAULT_PASSWORD_OPTIONS, ...options });
}

describe('PasswordGenerator', () => {
  it('draws the right length, in the alphabet, with every kind (1 000 draws)', () => {
    const defaults = policy();
    const alphabet = new Set(defaults.alphabet());
    for (let i = 0; i < 1000; i++) {
      const password = generator.generate(defaults);
      expect(password).toHaveLength(16);
      expect(Array.from(password).every((char) => alphabet.has(char))).toBe(true);
      expect(new Set(Array.from(password).map(kindOf))).toEqual(new Set(CHAR_KINDS));
    }
  });

  it('never uses ambiguous or excluded characters (10 000 draws)', () => {
    const strict = policy({ avoidAmbiguous: true, exclude: 'xyz' });
    for (let i = 0; i < 10_000; i++) {
      expect(generator.generate(strict)).not.toMatch(new RegExp(`[${AMBIGUOUS}xyz]`));
    }
  });

  it('uses only the chosen symbols', () => {
    const chosen = policy({ symbols: '@#' });
    for (let i = 0; i < 200; i++) {
      for (const char of generator.generate(chosen)) {
        if (kindOf(char) === 'symbol') expect('@#').toContain(char);
      }
    }
  });

  it('refuses a policy with issues', () => {
    expect(() => generator.generate(policy({ symbols: '' }))).toThrow(
      expect.objectContaining({ code: 'invalid-policy' }) as RandomError,
    );
  });

  it('gives up after 1 000 tries when a kind never comes (spec E6)', () => {
    // A source stuck on 0 always picks the first character: never a digit.
    const source = new ConstantSource(0);
    const stuck = new PasswordGenerator(new UniformPicker(source));
    expect(() => stuck.generate(policy({ kinds: ['lower', 'digit'] }))).toThrow(
      expect.objectContaining({ code: 'retry-limit' }) as RandomError,
    );
    expect(source.calls).toBe(MAX_TRIES * 16);
  });

  it('draws 50 passwords of 128 characters quickly', () => {
    const long = policy({ length: 128 });
    const start = performance.now();
    for (let i = 0; i < 50; i++) generator.generate(long);
    // Indicative: the spec targets 10 ms; the bound leaves room for a slow test machine.
    expect(performance.now() - start).toBeLessThan(250);
  });
});

describe('PasswordGenerator statistics (true randomness, tolerant thresholds)', () => {
  it('spreads characters evenly over the alphabet and the positions', () => {
    const defaults = policy();
    const alphabet = defaults.alphabet();
    const index = new Map(alphabet.map((char, i) => [char, i]));
    const counts = new Array<number>(alphabet.length).fill(0);
    const kindAt: Record<'first' | 'last', Record<CharKind, number>> = {
      first: { lower: 0, upper: 0, digit: 0, symbol: 0 },
      last: { lower: 0, upper: 0, digit: 0, symbol: 0 },
    };
    for (let i = 0; i < 10_000; i++) {
      const password = generator.generate(defaults);
      for (const char of password) {
        const at = index.get(char) ?? -1;
        counts[at] = (counts[at] ?? 0) + 1;
      }
      kindAt.first[kindOf(password.charAt(0))] += 1;
      kindAt.last[kindOf(password.charAt(15))] += 1;
    }
    // Rejection of passwords missing a kind slightly favours the small sets (digits),
    // so compare each set with itself, not across sets: 86 degrees of freedom overall
    // would mix both effects.
    for (const set of defaults.sets()) {
      const setCounts = set.chars.map((char) => counts[index.get(char) ?? -1] ?? 0);
      // 9 to 25 degrees of freedom; 73.9 is p = 1e-6 for 25.
      expect(chiSquared(setCounts)).toBeLessThan(73.9);
    }
    // The first character is not more often a symbol than the last one: 2 × 4 table.
    let statistic = 0;
    for (const kind of CHAR_KINDS) {
      const total = kindAt.first[kind] + kindAt.last[kind];
      const expected = total / 2;
      statistic +=
        (kindAt.first[kind] - expected) ** 2 / expected +
        (kindAt.last[kind] - expected) ** 2 / expected;
    }
    // 3 degrees of freedom, p = 1e-6.
    expect(statistic).toBeLessThan(30.7);
  });
});
