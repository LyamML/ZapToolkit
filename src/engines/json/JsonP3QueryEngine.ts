import {
  DetailedJSONPathError,
  JSONPathError,
  jsonpath,
  type JSONPathNode,
  type JSONPathQuery,
  type JSONValue,
} from 'json-p3';

import { nodeAt, toPlainValue, type JsonNode } from './JsonNode';
import { JsonQueryError, type JsonQueryEngine, type QueryMatch } from './JsonQueryEngine';

/**
 * JSONPath with `json-p3` (RFC 9535): the query is parsed and interpreted, never turned into
 * code, so a filter cannot run anything. The page stops the worker after 2 s.
 */
export class JsonP3QueryEngine implements JsonQueryEngine {
  query(root: JsonNode, expression: string): readonly QueryMatch[] {
    let compiled: JSONPathQuery;
    try {
      compiled = jsonpath.compile(expression);
    } catch (error) {
      throw toQueryError(error);
    }
    const data = toPlainValue(root) as JSONValue;
    let nodes: JSONPathNode[];
    try {
      nodes = compiled.find(data);
    } catch (error) {
      throw toQueryError(error);
    }
    return nodes.flatMap(({ location }) => {
      const node = nodeAt(root, location);
      return node === undefined ? [] : [{ location, node }];
    });
  }
}

function toQueryError(error: unknown): unknown {
  if (error instanceof DetailedJSONPathError) {
    return new JsonQueryError(error.message, error.span.start + 1);
  }
  if (error instanceof JSONPathError) {
    return new JsonQueryError(error.message, 1);
  }
  return error;
}
