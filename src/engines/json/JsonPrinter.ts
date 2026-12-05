import type { JsonMember, JsonNode } from './JsonNode';

/** Two spaces, four spaces or a tab (spec § 2.1). */
export type JsonIndent = 2 | 4 | 'tab';

export interface PrintOptions {
  /** `undefined` writes everything on one line (minify). */
  readonly indent?: JsonIndent;
  /** Keys from A to Z at every depth; arrays keep their order. */
  readonly sortKeys?: boolean;
}

/** Compares two keys by Unicode code point: the same order whatever the language. */
export function compareKeys(left: string, right: string): number {
  const a = Array.from(left);
  const b = Array.from(right);
  const length = Math.min(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const difference = (a[index]?.codePointAt(0) ?? 0) - (b[index]?.codePointAt(0) ?? 0);
    if (difference !== 0) {
      return difference;
    }
  }
  return a.length - b.length;
}

/**
 * Writes a tree back as JSON text. Numbers and strings are written exactly as they were
 * read (`1.0` stays `1.0`, twenty digits stay twenty digits), so formatting or minifying
 * never changes a value.
 */
export function printJson(node: JsonNode, options: PrintOptions = {}): string {
  const parts: string[] = [];
  const unit =
    options.indent === undefined
      ? ''
      : options.indent === 'tab'
        ? '\t'
        : ' '.repeat(options.indent);
  write(node, '', parts, unit, options.sortKeys === true);
  return parts.join('');
}

function write(
  node: JsonNode,
  indent: string,
  parts: string[],
  unit: string,
  sortKeys: boolean,
): void {
  switch (node.kind) {
    case 'object': {
      const entries = sortKeys
        ? [...node.entries].sort((a, b) => compareKeys(a.key, b.key))
        : node.entries;
      writeList(entries, '{', '}', indent, parts, unit, (entry: JsonMember, inner) => {
        parts.push(entry.keyRaw ?? JSON.stringify(entry.key), unit === '' ? ':' : ': ');
        write(entry.value, inner, parts, unit, sortKeys);
      });
      return;
    }
    case 'array':
      writeList(node.items, '[', ']', indent, parts, unit, (item, inner) => {
        write(item, inner, parts, unit, sortKeys);
      });
      return;
    case 'string':
      parts.push(node.raw);
      return;
    case 'number':
      parts.push(node.raw);
      return;
    case 'boolean':
      parts.push(node.value ? 'true' : 'false');
      return;
    case 'null':
      parts.push('null');
  }
}

function writeList<T>(
  list: readonly T[],
  open: string,
  close: string,
  indent: string,
  parts: string[],
  unit: string,
  writeOne: (item: T, inner: string) => void,
): void {
  if (list.length === 0) {
    parts.push(open, close);
    return;
  }
  const inner = indent + unit;
  const lineBreak = unit === '' ? '' : '\n';
  parts.push(open, lineBreak);
  list.forEach((item, index) => {
    parts.push(inner);
    writeOne(item, inner);
    parts.push(index < list.length - 1 ? ',' : '', lineBreak);
  });
  parts.push(indent, close);
}

/** A string node for a value Zap writes itself (no text it was read from). */
export function stringNode(value: string): JsonNode {
  return { kind: 'string', value, raw: JSON.stringify(value), offset: 0, length: 0 };
}
