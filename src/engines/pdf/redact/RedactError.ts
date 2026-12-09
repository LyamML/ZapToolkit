import { ZapError } from '../../shared/ZapError';
import type { VerificationProblem } from './RedactionVerifier';

export type RedactErrorCode =
  /** No zone to burn. */
  | 'nothing-to-redact'
  /** More than 100 pages with zones in one pass (E4). */
  | 'too-many-pages'
  /** Zones or searches the page could not have sent. */
  | 'invalid-plan'
  /** A page could not be drawn, or is too large even at the lowest resolution (E5). */
  | 'render-failed'
  /** The page or the file asks for more than the limits (Flate bomb, XObject fan-out). */
  | 'too-complex'
  /** The written file failed a check of spec § 6: nothing is offered (E6). */
  | 'verification-failed'
  /** Anything else that stopped the write. */
  | 'write-failed';

export interface RedactErrorOptions extends ErrorOptions {
  /** What the verification found, for the UI (E6). Never put in the message: it holds text. */
  readonly problems?: readonly VerificationProblem[];
}

/** Error of the redaction engine. The UI turns its `code` into a message. */
export class RedactError extends ZapError {
  declare readonly code: RedactErrorCode;
  readonly problems: readonly VerificationProblem[];

  constructor(code: RedactErrorCode, message: string, options: RedactErrorOptions = {}) {
    super(message, code, options.cause === undefined ? undefined : { cause: options.cause });
    this.problems = options.problems ?? [];
  }
}
