import { CryptoRandomSource } from './CryptoRandomSource';
import { entropyOf } from './Entropy';
import { PassphraseGenerator } from './PassphraseGenerator';
import {
  DEFAULT_PASSPHRASE_OPTIONS,
  PassphrasePolicy,
  type PassphraseOptions,
} from './PassphrasePolicy';
import { RandomError } from './RandomError';
import { UniformPicker } from './UniformPicker';
import { WordList } from './WordList';
import { ScriptedSource } from './testing';
import { EN_EFF } from './wordlists/en-eff';
import { FR_ZAP } from './wordlists/fr-zap';

const generator = new PassphraseGenerator(new UniformPicker(CryptoRandomSource.fromGlobal()));
const small = new WordList('en', ['apple', 'brick', 'cloud', 'dune']);

function policy(list: WordList, options: Partial<PassphraseOptions> = {}): PassphrasePolicy {
  return new PassphrasePolicy(list, { ...DEFAULT_PASSPHRASE_OPTIONS, ...options });
}

describe('PassphraseGenerator', () => {
  it('draws 7 capitalised words joined by a hyphen by default', () => {
    const phrase = generator.generate(policy(FR_ZAP));
    const words = phrase.split('-');
    expect(words).toHaveLength(7);
    for (const word of words) {
      expect(word).toMatch(/^[A-Z][a-z]{3,8}$/);
      expect(FR_ZAP.words).toContain(word.toLowerCase());
    }
  });

  it.each(['-', '.', '_', ' '] as const)('uses the separator "%s"', (separator) => {
    const phrase = generator.generate(policy(small, { separator, words: 3, capitalize: false }));
    expect(phrase.split(separator)).toHaveLength(3);
    expect(phrase).toMatch(/^[a-z]/);
  });

  it('adds one digit at the end of one word', () => {
    for (let i = 0; i < 200; i++) {
      const words = generator.generate(policy(EN_EFF, { addDigit: true })).split('-');
      const withDigit = words.filter((word) => /\d/.test(word));
      expect(withDigit).toHaveLength(1);
      expect(withDigit[0]).toMatch(/^[A-Z][a-z]+\d$/);
    }
  });

  it('places the digit where the picker says', () => {
    // Words 0, 1, 2, then word index 1 and digit 7.
    const scripted = new PassphraseGenerator(
      new UniformPicker(new ScriptedSource([0, 1, 2, 1, 7])),
    );
    expect(scripted.generate(policy(small, { words: 3, addDigit: true }))).toBe(
      'Apple-Brick7-Cloud',
    );
  });

  it.each([2, 13, 1.5])('refuses %s words', (words) => {
    expect(() => generator.generate(policy(small, { words }))).toThrow(RandomError);
  });

  it('refuses a list of one word', () => {
    expect(() => generator.generate(policy(new WordList('en', ['solo'])))).toThrow(RandomError);
  });

  it('spreads the words over the list (140 000 words drawn)', () => {
    const counts = new Map<string, number>();
    const defaults = policy(FR_ZAP, { capitalize: false });
    for (let i = 0; i < 20_000; i++) {
      for (const word of generator.generate(defaults).split('-')) {
        counts.set(word, (counts.get(word) ?? 0) + 1);
      }
    }
    // About 18 per word; 50 is more than 7 standard deviations away.
    expect(Math.max(...counts.values())).toBeLessThanOrEqual(50);
  });
});

describe('PassphrasePolicy entropy (spec § 6)', () => {
  it('counts the words and the digit', () => {
    expect(entropyOf(policy(FR_ZAP))).toBeCloseTo(90.5, 1);
    expect(entropyOf(policy(EN_EFF))).toBeCloseTo(90.5, 1);
    const withDigit = entropyOf(policy(FR_ZAP, { addDigit: true }));
    expect(withDigit - entropyOf(policy(FR_ZAP))).toBeCloseTo(Math.log2(70), 6);
    // Capitals add nothing.
    expect(entropyOf(policy(FR_ZAP, { capitalize: false }))).toBe(entropyOf(policy(FR_ZAP)));
  });
});
