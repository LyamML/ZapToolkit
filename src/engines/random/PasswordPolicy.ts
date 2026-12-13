import {
  AMBIGUOUS,
  CHAR_KINDS,
  CharacterSet,
  DEFAULT_SYMBOLS,
  cleanCharacters,
  type CharKind,
} from './CharacterSet';
import type { Countable } from './Entropy';

export const PASSWORD_LENGTH = { min: 4, max: 128, default: 16 } as const;

/** Why a policy cannot draw anything (spec E4). */
export type PolicyIssue =
  | { readonly code: 'length-out-of-range' }
  | { readonly code: 'no-kind' }
  | { readonly code: 'too-short'; readonly needed: number }
  | { readonly code: 'kind-empty'; readonly kind: CharKind };

export interface PasswordOptions {
  readonly length: number;
  readonly kinds: readonly CharKind[];
  readonly symbols: string;
  readonly avoidAmbiguous: boolean;
  readonly exclude: string;
}

export const DEFAULT_PASSWORD_OPTIONS: PasswordOptions = {
  length: PASSWORD_LENGTH.default,
  kinds: CHAR_KINDS,
  symbols: DEFAULT_SYMBOLS,
  avoidAmbiguous: false,
  exclude: '',
};

/** The rules of a random password: length, kinds that must appear, characters left out. */
export class PasswordPolicy implements Countable {
  readonly length: number;
  readonly kinds: readonly CharKind[];
  readonly symbols: string;
  readonly avoidAmbiguous: boolean;
  readonly exclude: string;
  readonly #sets: readonly CharacterSet[];

  constructor(options: PasswordOptions = DEFAULT_PASSWORD_OPTIONS) {
    this.length = options.length;
    // Kinds in their fixed order, each once.
    this.kinds = CHAR_KINDS.filter((kind) => options.kinds.includes(kind));
    this.symbols = cleanCharacters(options.symbols);
    this.avoidAmbiguous = options.avoidAmbiguous;
    this.exclude = cleanCharacters(options.exclude);
    const removed = new Set(Array.from(this.exclude + (this.avoidAmbiguous ? AMBIGUOUS : '')));
    this.#sets = this.kinds.map((kind) => CharacterSet.of(kind, this.symbols).without(removed));
  }

  /** The character sets of the chosen kinds, once exclusions are applied. */
  sets(): readonly CharacterSet[] {
    return this.#sets;
  }

  /** Every character a position can take. */
  alphabet(): string[] {
    return this.#sets.flatMap((set) => set.chars);
  }

  /** Empty when the policy can draw; otherwise each reason, for the field it concerns. */
  issues(): PolicyIssue[] {
    const issues: PolicyIssue[] = [];
    if (
      !Number.isInteger(this.length) ||
      this.length < PASSWORD_LENGTH.min ||
      this.length > PASSWORD_LENGTH.max
    ) {
      issues.push({ code: 'length-out-of-range' });
    }
    if (this.kinds.length === 0) {
      issues.push({ code: 'no-kind' });
    } else if (this.length < this.kinds.length) {
      issues.push({ code: 'too-short', needed: this.kinds.length });
    }
    for (const set of this.#sets) {
      if (set.size() === 0) {
        issues.push({ code: 'kind-empty', kind: set.kind });
      }
    }
    return issues;
  }

  /**
   * Passwords of `length` over the alphabet that hold at least one character of each kind,
   * by inclusion-exclusion over the kinds (at most 16 terms).
   */
  combinations(): bigint {
    const sizes = this.#sets.map((set) => BigInt(set.size()));
    const total = sizes.reduce((sum, size) => sum + size, 0n);
    const length = BigInt(this.length);
    let count = 0n;
    for (let mask = 0; mask < 1 << sizes.length; mask++) {
      let left = total;
      let sign = 1n;
      sizes.forEach((size, index) => {
        if (mask & (1 << index)) {
          left -= size;
          sign = -sign;
        }
      });
      count += sign * left ** length;
    }
    return count;
  }
}
