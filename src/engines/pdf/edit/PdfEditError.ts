import { ZapError } from '../../shared/ZapError';

export type PdfEditErrorCode =
  /** A character no font can write (spec § 3.4). */
  | 'unsupported-character'
  /** A Zap font could not be loaded (E11). */
  | 'font-unavailable'
  /** An image under a whiteout zone is in a format Zap cannot rewrite. */
  | 'image-not-erasable'
  /** The written file still has removed text, or more than one revision (E9). */
  | 'verification-failed'
  /** A replaced word is in a font Zap cannot write back (vertical writing, E6). */
  | 'not-replaceable'
  /** The page or the file asks for more than the limits (Flate bomb, XObject fan-out). */
  | 'too-complex'
  /** Anything else that stopped the write (E9). */
  | 'write-failed';

export interface PdfEditErrorOptions extends ErrorOptions {
  readonly character?: string;
}

/** Error of the PDF editor's writer. The UI turns its `code` into a message. */
export class PdfEditError extends ZapError {
  declare readonly code: PdfEditErrorCode;
  /** The character that stopped the write, for `unsupported-character`. */
  readonly character: string | undefined;

  constructor(code: PdfEditErrorCode, message: string, options: PdfEditErrorOptions = {}) {
    super(message, code, options.cause === undefined ? undefined : { cause: options.cause });
    this.character = options.character;
  }
}
