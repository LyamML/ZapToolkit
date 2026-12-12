import { RandomError } from './RandomError';
import type { PasswordPolicy } from './PasswordPolicy';
import type { UniformPicker } from './UniformPicker';

/** Tries before a password that misses a kind is given up (spec E6). */
export const MAX_TRIES = 1000;

/**
 * Draws passwords. Each character is drawn in the whole alphabet; a password that misses
 * a chosen kind is drawn again in full. Every valid password keeps the same chance, unlike
 * "one of each kind, then shuffle", which favours the small sets (spec § 4.2).
 */
export class PasswordGenerator {
  readonly #picker: UniformPicker;

  constructor(picker: UniformPicker) {
    this.#picker = picker;
  }

  generate(policy: PasswordPolicy): string {
    const [issue] = policy.issues();
    if (issue !== undefined) {
      throw new RandomError('invalid-policy', `Cannot draw a password: ${issue.code}`);
    }
    const alphabet = policy.alphabet();
    const sets = policy.sets().map((set) => new Set(set.chars));
    for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
      const chars = Array.from({ length: policy.length }, () => this.#picker.pick(alphabet));
      if (sets.every((set) => chars.some((char) => set.has(char)))) {
        return chars.join('');
      }
    }
    throw new RandomError('retry-limit', `No valid password after ${String(MAX_TRIES)} tries`);
  }
}
