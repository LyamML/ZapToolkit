import type { Countable } from './Entropy';

export const PIN_DIGITS = { min: 4, max: 12, default: 6 } as const;

export interface PinOptions {
  readonly digits: number;
  readonly avoidEasy: boolean;
}

export const DEFAULT_PIN_OPTIONS: PinOptions = { digits: PIN_DIGITS.default, avoidEasy: true };

/**
 * An easy code (spec A3): one digit repeated (000000), or a run up or down by one with no
 * wrap-around (123456, 987654). Dates are not counted: too many codes for a doubtful rule.
 */
export function isEasyPin(pin: string): boolean {
  if (!/^\d{2,}$/.test(pin)) {
    return false;
  }
  const steps = new Set<number>();
  for (let i = 1; i < pin.length; i++) {
    steps.add(pin.charCodeAt(i) - pin.charCodeAt(i - 1));
  }
  const [step] = steps;
  return steps.size === 1 && (step === 0 || step === 1 || step === -1);
}

/** The rules of a PIN: how many digits, easy codes left out or not. */
export class PinPolicy implements Countable {
  readonly digits: number;
  readonly avoidEasy: boolean;

  constructor(options: PinOptions = DEFAULT_PIN_OPTIONS) {
    this.digits = options.digits;
    this.avoidEasy = options.avoidEasy;
  }

  isValid(): boolean {
    return (
      Number.isInteger(this.digits) &&
      this.digits >= PIN_DIGITS.min &&
      this.digits <= PIN_DIGITS.max
    );
  }

  /** Easy codes of this length: 10 repeated digits, and the runs that fit in 0–9 both ways. */
  easyCount(): number {
    const runs = Math.max(0, 10 - this.digits + 1);
    return 10 + 2 * runs;
  }

  combinations(): bigint {
    const all = 10n ** BigInt(this.digits);
    return this.avoidEasy ? all - BigInt(this.easyCount()) : all;
  }
}
