import { ZapError } from '../shared/ZapError';

export type PdfErrorCode =
  | 'not-a-pdf'
  | 'file-too-large'
  | 'encrypted'
  | 'unreadable'
  | 'too-many-files'
  | 'total-too-large'
  | 'too-many-pages'
  | 'invalid-range'
  | 'empty-sequence'
  | 'write-failed';

export interface PdfErrorOptions extends ErrorOptions {
  /** Name of the file the error is about, shown to the user. */
  readonly fileName?: string;
}

/** Error raised by the PDF engine. The UI turns its `code` into a message. */
export class PdfError extends ZapError {
  declare readonly code: PdfErrorCode;
  readonly fileName: string | undefined;

  constructor(code: PdfErrorCode, message: string, options: PdfErrorOptions = {}) {
    super(message, code, options.cause === undefined ? undefined : { cause: options.cause });
    this.fileName = options.fileName;
  }
}
