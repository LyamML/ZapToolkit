import type { PassphrasePolicy } from './PassphrasePolicy';
import { RandomError } from './RandomError';
import type { UniformPicker } from './UniformPicker';

/** Draws passphrases: independent words, then one digit at the end of a random word. */
export class PassphraseGenerator {
  readonly #picker: UniformPicker;

  constructor(picker: UniformPicker) {
    this.#picker = picker;
  }

  generate(policy: PassphrasePolicy): string {
    if (!policy.isValid()) {
      throw new RandomError('invalid-policy', 'Cannot draw a passphrase with these settings');
    }
    const words = Array.from({ length: policy.words }, () => {
      const word = this.#picker.pick(policy.list.words);
      return policy.capitalize ? word.charAt(0).toUpperCase() + word.slice(1) : word;
    });
    if (policy.addDigit) {
      const index = this.#picker.below(words.length);
      words[index] = `${words[index] ?? ''}${String(this.#picker.below(10))}`;
    }
    return words.join(policy.separator);
  }
}
