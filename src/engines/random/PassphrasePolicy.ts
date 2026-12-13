import type { Countable } from './Entropy';
import type { WordList } from './WordList';

export const PASSPHRASE_WORDS = { min: 3, max: 12, default: 7 } as const;

/** The closed list of separators (spec A2): never empty, so the words stay apart. */
export const SEPARATORS = ['-', '.', '_', ' '] as const;
export type Separator = (typeof SEPARATORS)[number];

export interface PassphraseOptions {
  readonly words: number;
  readonly separator: Separator;
  readonly capitalize: boolean;
  readonly addDigit: boolean;
}

export const DEFAULT_PASSPHRASE_OPTIONS: PassphraseOptions = {
  words: PASSPHRASE_WORDS.default,
  separator: '-',
  capitalize: true,
  addDigit: false,
};

/** The rules of a passphrase: how many words, from which list, written how. */
export class PassphrasePolicy implements Countable {
  readonly words: number;
  readonly list: WordList;
  readonly separator: Separator;
  readonly capitalize: boolean;
  readonly addDigit: boolean;

  constructor(list: WordList, options: PassphraseOptions = DEFAULT_PASSPHRASE_OPTIONS) {
    this.list = list;
    this.words = options.words;
    this.separator = options.separator;
    this.capitalize = options.capitalize;
    this.addDigit = options.addDigit;
  }

  isValid(): boolean {
    return (
      Number.isInteger(this.words) &&
      this.words >= PASSPHRASE_WORDS.min &&
      this.words <= PASSPHRASE_WORDS.max &&
      this.list.size() > 1
    );
  }

  /**
   * Word sequences (repeats allowed), times the word that gets a digit and the digit.
   * Capitals add nothing: every word gets one.
   */
  combinations(): bigint {
    const sequences = BigInt(this.list.size()) ** BigInt(this.words);
    return this.addDigit ? sequences * BigInt(this.words) * 10n : sequences;
  }
}
