/**
 * Base class for every error an engine can raise.
 *
 * The `code` is stable and meant for the UI, which maps it to a message for the user;
 * the `message` is for developers and logs.
 */
export class ZapError extends Error {
  readonly code: string;

  constructor(message: string, code: string, options?: ErrorOptions) {
    super(message, options);
    this.name = new.target.name;
    this.code = code;
  }
}
