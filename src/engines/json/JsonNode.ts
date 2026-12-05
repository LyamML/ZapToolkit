/**
 * Zap's own tree of a JSON document. Objects keep their members in an array, never in a
 * JavaScript object indexed by the document's keys: a key such as `__proto__` stays an
 * ordinary string and cannot reach `Object.prototype`. Numbers and strings keep the text
 * they were written with, so formatting never rounds `12345678901234567890` nor rewrites
 * `1.0` or `"é"`.
 *
 * Every node knows where it sits in the text (`offset`, `length`, in UTF-16 code units),
 * which links the text, the tree, the query results and the schema errors.
 */
export type JsonNode = JsonObject | JsonArray | JsonString | JsonNumber | JsonBoolean | JsonNull;

interface Located {
  readonly offset: number;
  readonly length: number;
}

export interface JsonMember {
  /** The key, decoded (`"a\"b"` gives `a"b`). */
  readonly key: string;
  /** The key as written, quotes included, when it comes from a text. */
  readonly keyRaw?: string;
  readonly keyOffset: number;
  readonly value: JsonNode;
}

export interface JsonObject extends Located {
  readonly kind: 'object';
  readonly entries: readonly JsonMember[];
}

export interface JsonArray extends Located {
  readonly kind: 'array';
  readonly items: readonly JsonNode[];
}

export interface JsonString extends Located {
  readonly kind: 'string';
  /** The decoded text. */
  readonly value: string;
  /** The string as written, quotes included. */
  readonly raw: string;
}

export interface JsonNumber extends Located {
  readonly kind: 'number';
  /** The number as written: never turned into a float. */
  readonly raw: string;
}

export interface JsonBoolean extends Located {
  readonly kind: 'boolean';
  readonly value: boolean;
}

export interface JsonNull extends Located {
  readonly kind: 'null';
}

/** Kinds that hold other values. */
export function isContainer(node: JsonNode): node is JsonObject | JsonArray {
  return node.kind === 'object' || node.kind === 'array';
}

/** The children of a node, with the key or the index that leads to each. */
export function childrenOf(node: JsonNode): readonly (readonly [string | number, JsonNode])[] {
  if (node.kind === 'object') {
    return node.entries.map((entry) => [entry.key, entry.value] as const);
  }
  if (node.kind === 'array') {
    return node.items.map((item, index) => [index, item] as const);
  }
  return [];
}

/** How many children a container has; 0 for a plain value. */
export function sizeOf(node: JsonNode): number {
  if (node.kind === 'object') {
    return node.entries.length;
  }
  return node.kind === 'array' ? node.items.length : 0;
}

/**
 * The node a path of keys and indexes leads to. With duplicate keys, the last one wins,
 * as in `JSON.parse`.
 */
export function nodeAt(
  root: JsonNode,
  location: readonly (string | number)[],
): JsonNode | undefined {
  let node: JsonNode | undefined = root;
  for (const step of location) {
    if (node === undefined) {
      return undefined;
    }
    node = childAt(node, step);
  }
  return node;
}

function childAt(node: JsonNode, step: string | number): JsonNode | undefined {
  if (node.kind === 'array' && typeof step === 'number') {
    return node.items[step];
  }
  if (node.kind === 'object' && typeof step === 'string') {
    return node.entries.findLast((entry) => entry.key === step)?.value;
  }
  return undefined;
}

/**
 * A plain JavaScript value for the libraries (JSONPath, JSON Schema). Members are defined,
 * not assigned: `__proto__` becomes an own property and the prototype never changes.
 * Numbers become floats here: only the libraries see them, never the text Zap writes.
 */
export function toPlainValue(node: JsonNode): unknown {
  switch (node.kind) {
    case 'object': {
      const value: Record<string, unknown> = {};
      for (const entry of node.entries) {
        Object.defineProperty(value, entry.key, {
          value: toPlainValue(entry.value),
          enumerable: true,
          writable: true,
          configurable: true,
        });
      }
      return value;
    }
    case 'array':
      return node.items.map(toPlainValue);
    case 'string':
    case 'boolean':
      return node.value;
    case 'number':
      return Number(node.raw);
    case 'null':
      return null;
  }
}
