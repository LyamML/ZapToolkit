import { ZapError } from '../shared/ZapError';
import type { JsonNode } from './JsonNode';
import type { PathStep } from './JsonPaths';

/** The JSON Schema versions the validator reads. */
export type SchemaDraft = '4' | '7' | '2019-09' | '2020-12';

/** What a message about a schema error needs. */
export interface SchemaIssueParams {
  /** `type`: the types allowed, and the type found. */
  readonly expected?: readonly string[];
  readonly actual?: string;
  /** `enum`, `const`: the values allowed, written as JSON (texts without quotes). */
  readonly values?: readonly string[];
  /** The value found, written the same way. */
  readonly value?: string;
  /** `required`, `additional`: the key in question. */
  readonly key?: string;
  /** Lengths, sizes and bounds. */
  readonly limit?: number;
  /** `pattern`, `format`. */
  readonly pattern?: string;
  readonly format?: string;
}

/** One way the document breaks the schema. */
export interface SchemaIssue {
  /** The rule broken (`type`, `enum`, `required`…; `additional` for a key not allowed). */
  readonly keyword: string;
  /** Where the value is in the document. */
  readonly location: readonly PathStep[];
  readonly params: SchemaIssueParams;
  /** Where the value is in the text, to go to its line. */
  readonly offset?: number;
}

export interface SchemaReport {
  readonly valid: boolean;
  readonly draft: SchemaDraft;
  /** Whether the draft was read in `$schema` (2020-12 otherwise). */
  readonly draftFromSchema: boolean;
  /** At most 200 (spec E17). */
  readonly issues: readonly SchemaIssue[];
  /** How many there are in all. */
  readonly total: number;
}

export type SchemaErrorCode =
  /** A `$ref` points outside the schema: Zap never loads it (spec E15). */
  | 'external-ref'
  /** The schema is not an object or a boolean, or a keyword is malformed (spec E14). */
  | 'schema-invalid'
  /** A `$ref` leads back to itself without reading anything: `{"$ref": "#"}`. */
  | 'schema-loop';

export class SchemaError extends ZapError {
  declare readonly code: SchemaErrorCode;

  /** @param ref the address of an external reference. */
  constructor(
    code: SchemaErrorCode,
    message: string,
    readonly ref?: string,
  ) {
    super(message, code);
  }
}

/**
 * Checks a document against a JSON Schema. The library stays behind this port; it must
 * interpret schemas, never compile them to code (the CSP forbids `eval`).
 */
export interface SchemaValidator {
  /** @throws SchemaError when the schema cannot be used. */
  validate(instance: JsonNode, schema: JsonNode): SchemaReport;
}
