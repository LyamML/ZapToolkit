import { ZapError } from '../shared/ZapError';
import type { FieldIssue } from './FieldIssue';

export type QrErrorCode =
  | 'content-empty'
  | 'content-too-long'
  | 'invalid-content'
  | 'image-too-large'
  | 'image-too-many-pixels'
  | 'logo-too-large'
  | 'logo-too-many-pixels'
  | 'encode-failed'
  | 'invalid-color'
  | 'not-an-image'
  | 'logo-not-an-image'
  | 'image-unreadable'
  | 'decode-timeout'
  | 'export-failed'
  | 'camera-unavailable';

export interface QrErrorOptions extends ErrorOptions {
  /** Invalid fields, for `invalid-content`. */
  readonly issues?: readonly FieldIssue[];
  /** Size of the content and the most the chosen level holds, for `content-too-long`. */
  readonly bytes?: number;
  readonly maxBytes?: number;
  /** Name of the file the error is about, shown to the user. */
  readonly fileName?: string;
}

/** Error raised by the QR engine. The UI turns its `code` (and its numbers) into a message. */
export class QrError extends ZapError {
  declare readonly code: QrErrorCode;
  readonly issues: readonly FieldIssue[];
  readonly bytes: number | undefined;
  readonly maxBytes: number | undefined;
  readonly fileName: string | undefined;

  constructor(code: QrErrorCode, message: string, options: QrErrorOptions = {}) {
    super(message, code, options.cause === undefined ? undefined : { cause: options.cause });
    this.issues = options.issues ?? [];
    this.bytes = options.bytes;
    this.maxBytes = options.maxBytes;
    this.fileName = options.fileName;
  }
}
