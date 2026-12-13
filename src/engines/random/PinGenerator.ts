import { isEasyPin, type PinPolicy } from './PinPolicy';
import { RandomError } from './RandomError';
import type { UniformPicker } from './UniformPicker';

/** Tries before a PIN that keeps coming out easy is given up (spec E6). */
export const MAX_TRIES = 1000;

/** Draws PINs digit by digit; an easy code is drawn again in full when asked to avoid it. */
export class PinGenerator {
  readonly #picker: UniformPicker;

  constructor(picker: UniformPicker) {
    this.#picker = picker;
  }

  generate(policy: PinPolicy): string {
    if (!policy.isValid()) {
      throw new RandomError('invalid-policy', 'Cannot draw a PIN with these settings');
    }
    for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
      const pin = Array.from({ length: policy.digits }, () => String(this.#picker.below(10))).join(
        '',
      );
      if (!policy.avoidEasy || !isEasyPin(pin)) {
        return pin;
      }
    }
    throw new RandomError('retry-limit', `No valid PIN after ${String(MAX_TRIES)} tries`);
  }
}
