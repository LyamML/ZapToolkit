import { JsonError } from './JsonError';
import { JSON_LIMITS } from './JsonLimits';
import { sizeOf, type JsonMember, type JsonNode } from './JsonNode';

/** What joins the keys of a flattened path (spec A3). */
export type FlatSeparator = '.' | '_' | '/';

/** Keys that would reach a prototype if a program rebuilt the object naively. */
const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);

const INDEX = /^(?:0|[1-9]\d*)$/;

function located<T extends object>(value: T): T & { offset: number; length: number } {
  return { ...value, offset: 0, length: 0 };
}

/**
 * Flattens nested objects and arrays into one object of paths:
 * `{"author": {"name": "Lea"}, "tools": [{"id": 1}]}` → `{"author.name": "Lea", "tools.0.id": 1}`.
 * Empty objects and arrays stay as values, so rebuilding gives the same document back.
 * A plain value, or an empty object or array, at the root has nothing to flatten and comes
 * back as it is.
 * @throws JsonError `flat-ambiguous` when a key is empty or holds the separator: the
 *   flat document would not rebuild into the same one.
 */
export function flattenJson(root: JsonNode, separator: FlatSeparator): JsonNode {
  if ((root.kind !== 'object' && root.kind !== 'array') || sizeOf(root) === 0) {
    return root;
  }
  const entries: JsonMember[] = [];
  collect(root, '', separator, entries);
  return located({ kind: 'object' as const, entries });
}

function collect(node: JsonNode, prefix: string, separator: string, entries: JsonMember[]): void {
  const isContainer = node.kind === 'object' || node.kind === 'array';
  if (!isContainer || (sizeOf(node) === 0 && prefix !== '')) {
    entries.push({ key: prefix, keyOffset: 0, value: node });
    return;
  }
  const join = (step: string) => (prefix === '' ? step : `${prefix}${separator}${step}`);
  if (node.kind === 'object') {
    for (const entry of node.entries) {
      if (entry.key === '' || entry.key.includes(separator)) {
        throw new JsonError('flat-ambiguous', 'A key would not come back the same', {
          key: entry.key,
        });
      }
      collect(entry.value, join(entry.key), separator, entries);
    }
  } else {
    node.items.forEach((item, index) => {
      collect(item, join(String(index)), separator, entries);
    });
  }
}

interface Leaf {
  readonly kind: 'leaf';
  readonly value: JsonNode;
  readonly keyOffset: number;
}

interface Branch {
  readonly kind: 'branch';
  /** A Map, never a plain object: no key can reach a prototype. */
  readonly children: Map<string, Leaf | Branch>;
  readonly keyOffset: number;
}

/**
 * Rebuilds nested objects from flat paths. Arrays come back where the keys are 0, 1, 2…
 * @param lineOf line of an offset of the text, for the conflict message.
 * @throws JsonError `not-flat` (the root is not an object), `forbidden-key` (a part of a
 *   key is `__proto__`, `constructor` or `prototype`) or `flat-conflict` (`a` and `a.b`).
 */
export function unflattenJson(
  root: JsonNode,
  separator: FlatSeparator,
  lineOf: (offset: number) => number,
): JsonNode {
  if (root.kind !== 'object') {
    throw new JsonError('not-flat', 'Only an object of flat keys can be rebuilt');
  }
  const top: Branch = { kind: 'branch', children: new Map(), keyOffset: root.offset };
  for (const entry of root.entries) {
    place(top, entry, separator, lineOf);
  }
  return build(top);
}

function place(
  top: Branch,
  entry: JsonMember,
  separator: string,
  lineOf: (offset: number) => number,
): void {
  const steps = entry.key.split(separator, JSON_LIMITS.maxDepth + 1);
  if (steps.length > JSON_LIMITS.maxDepth) {
    throw new JsonError('too-deep', 'A key has more parts than the depth limit');
  }
  if (steps.some((step) => FORBIDDEN.has(step))) {
    throw new JsonError('forbidden-key', 'A key leads to a prototype', { key: entry.key });
  }
  const conflict = (path: string, other: Leaf | Branch): JsonError =>
    new JsonError('flat-conflict', 'A key is both a value and an object', {
      key: path,
      lines: [lineOf(other.keyOffset), lineOf(entry.keyOffset)],
    });
  let branch = top;
  steps.forEach((step, index) => {
    const path = steps.slice(0, index + 1).join(separator);
    const existing = branch.children.get(step);
    if (index === steps.length - 1) {
      if (existing !== undefined) {
        throw conflict(path, existing);
      }
      branch.children.set(step, { kind: 'leaf', value: entry.value, keyOffset: entry.keyOffset });
      return;
    }
    if (existing?.kind === 'leaf') {
      throw conflict(path, existing);
    }
    const next: Branch = existing ?? {
      kind: 'branch',
      children: new Map(),
      keyOffset: entry.keyOffset,
    };
    branch.children.set(step, next);
    branch = next;
  });
}

function build(branch: Branch): JsonNode {
  const keys = [...branch.children.keys()];
  const child = (key: string): JsonNode => {
    const node = branch.children.get(key);
    return node === undefined
      ? located({ kind: 'null' as const })
      : node.kind === 'leaf'
        ? node.value
        : build(node);
  };
  const isArray =
    keys.length > 0 &&
    keys.every((key) => INDEX.test(key)) &&
    keys.every((_, index) => branch.children.has(String(index)));
  if (isArray) {
    return located({ kind: 'array' as const, items: keys.map((_, index) => child(String(index))) });
  }
  return located({
    kind: 'object' as const,
    entries: keys.map((key) => ({ key, keyOffset: 0, value: child(key) })),
  });
}
