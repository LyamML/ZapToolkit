import type { JsonIssue } from '../json/JsonParser';
import { ZapError } from '../shared/ZapError';

export type DataErrorCode =
  /** Nothing but white space (E1). */
  | 'empty'
  /** Over the size limit of the format (E3): `bytes`, `limit`. */
  | 'too-large'
  /** Nested deeper than the limit (E4): `limit`. */
  | 'too-deep'
  /** E5: `limit`. */
  | 'too-many-cells'
  | 'too-many-columns'
  | 'too-many-elements'
  /** A CSV record longer than the limit (and no open quote): `position`, `limit`. */
  | 'line-too-long'
  /** E6: more YAML aliases than the limit, or an expansion past the output limit. */
  | 'alias-limit'
  /** E6: more YAML anchors than the limit, refused before the parser slows down. */
  | 'anchor-limit'
  /** E7: a DOCTYPE that declares entities. */
  | 'xml-entities'
  /** E2: the source does not read; `position`, `reason`, `jsonIssue` for JSON. */
  | 'invalid-source'
  /** E8: the root cannot be written as rows (CSV, TSV). */
  | 'not-tabular'
  /** E8: TOML wants an object at the root. */
  | 'toml-root'
  /** E8: `null` in a TOML array, or refused by the option: `path`. */
  | 'toml-null'
  /** E9: a value the target cannot hold: `path`, `reason`, `character`. */
  | 'not-representable'
  /** E13: the output would pass the limit: `limit`. */
  | 'output-too-large'
  /** E12: a file that is not text. */
  | 'not-text'
  /** § 2.5 step 6: nothing recognised. */
  | 'unknown-format'
  /** Same format on both sides (only CSV and TSV may). */
  | 'same-format'
  /** Nested headers: a part is `__proto__`, `constructor` or `prototype`: `key`. */
  | 'forbidden-key'
  /** Nested headers: `a` and `a.b` both present: `key`. */
  | 'header-conflict'
  /** The library of the format could not be loaded. */
  | 'reader-unavailable';

/** Why a source does not read, one sentence each in the page. */
export type SourceIssueReason =
  | 'csv-unclosed-quote'
  | 'csv-text-after-quote'
  | 'json'
  | 'yaml-syntax'
  | 'yaml-duplicate-key'
  | 'yaml-tab-indent'
  | 'yaml-complex-key'
  | 'xml-tag'
  | 'xml-attribute'
  | 'xml-structure'
  | 'xml-character'
  | 'xml-unknown-entity'
  | 'toml-syntax'
  | 'toml-duplicate-key';

/** Line and column, both from 1. */
export interface SourcePosition {
  readonly line: number;
  readonly column: number;
}

/** Why a value cannot be written in the target (E9). */
export type UnrepresentableReason =
  /** An integer past 64 bits, to TOML. */
  | 'integer-range'
  /** A character XML 1.0 does not allow. */
  | 'xml-character'
  /** A character TOML cannot write: half of a surrogate pair. */
  | 'toml-character';

export interface DataErrorDetails {
  readonly bytes?: number;
  readonly limit?: number;
  readonly position?: SourcePosition;
  readonly reason?: SourceIssueReason;
  readonly jsonIssue?: JsonIssue;
  /** `tags[2]`, `a.b`. */
  readonly path?: string;
  readonly unrepresentable?: UnrepresentableReason;
  /** `U+0007`. */
  readonly character?: string;
  readonly key?: string;
  /** The entity or tag in question (`&foo;`). */
  readonly name?: string;
}

/** Error raised by the data formats engine. The page turns its code into a sentence. */
export class DataError extends ZapError {
  declare readonly code: DataErrorCode;
  readonly details: DataErrorDetails;

  constructor(code: DataErrorCode, details: DataErrorDetails = {}) {
    super(`Data formats: ${code}`, code);
    this.details = details;
  }
}

/** `U+0007` for a character. */
export function codePointName(char: string): string {
  return `U+${(char.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`;
}
