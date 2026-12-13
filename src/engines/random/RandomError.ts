import { ZapError } from '../shared/ZapError';

export type RandomErrorCode =
  /** The browser has no `crypto.getRandomValues` (spec E1): there is no weaker fallback. */
  | 'no-crypto'
  /** A bound of the picker or a policy is outside what the engine accepts. */
  | 'out-of-range'
  /** The policy cannot produce anything (spec E4); `PasswordPolicy.issues()` says why. */
  | 'invalid-policy'
  /** Rejection sampling gave up after its last try (spec E6). */
  | 'retry-limit';

/** Error raised by the random engine. The UI turns its `code` into a message. */
export class RandomError extends ZapError {
  declare readonly code: RandomErrorCode;

  constructor(code: RandomErrorCode, message: string) {
    super(message, code);
  }
}
