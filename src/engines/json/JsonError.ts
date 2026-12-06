import { ZapError } from '../shared/ZapError';

export type JsonErrorCode =
  /** The text is over the size limit. */
  | 'too-large'
  /** Objects and arrays are nested deeper than the limit. */
  | 'too-deep'
  /** A file is not UTF-8 text. */
  | 'not-text'
  /** Unflatten: a key leads to `__proto__`, `constructor` or `prototype`. */
  | 'forbidden-key'
  /** Unflatten: a key is both a value and an object. */
  | 'flat-conflict'
  /** Flatten: a key is empty or holds the separator, so rebuilding would change it. */
  | 'flat-ambiguous'
  /** Unflatten: the document is not an object of flat keys. */
  | 'not-flat'
  /** Unescape: the text is not an escaped JSON string. */
  | 'not-escaped';

export interface JsonErrorDetails {
  readonly bytes?: number;
  /** The key in question (forbidden key, conflict). */
  readonly key?: string;
  /** Lines of the keys in conflict, from 1. */
  readonly lines?: readonly number[];
}

/** Error raised by the JSON engine. The UI turns its `code` and details into a message. */
export class JsonError extends ZapError {
  declare readonly code: JsonErrorCode;
  readonly details: JsonErrorDetails;

  constructor(code: JsonErrorCode, message: string, details: JsonErrorDetails = {}) {
    super(message, code);
    this.details = details;
  }
}
