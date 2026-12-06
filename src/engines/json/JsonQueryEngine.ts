import { ZapError } from '../shared/ZapError';
import type { JsonNode } from './JsonNode';
import type { PathStep } from './JsonPaths';

/** A value found by a query, with where it is. */
export interface QueryMatch {
  readonly location: readonly PathStep[];
  /** Zap's node, so the value is written back with its raw numbers and its position. */
  readonly node: JsonNode;
}

/** A query that does not follow the JSONPath syntax. */
export class JsonQueryError extends ZapError {
  declare readonly code: 'query-syntax';

  /** @param column where the fault is in the query, from 1. */
  constructor(
    message: string,
    readonly column: number,
  ) {
    super(message, 'query-syntax');
  }
}

/**
 * Runs a JSONPath query (RFC 9535) on a document. The library stays behind this port, as
 * the PDF library stays behind `PdfGateway`.
 */
export interface JsonQueryEngine {
  /** @throws JsonQueryError when the query is not valid JSONPath. */
  query(root: JsonNode, expression: string): readonly QueryMatch[];
}
