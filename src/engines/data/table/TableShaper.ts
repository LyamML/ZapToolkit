import type { JsonArray, JsonNode } from '../../json/JsonNode';
import { printJson } from '../../json/JsonPrinter';
import { DataError } from '../DataError';
import type { LossLog } from '../model/Loss';
import type { ValueNode } from '../model/ValueTree';
import { safeJsonTree } from '../json/SafeJson';

/** One cell to write: its text, and whether it was a text (only texts are guarded). */
export interface TableCell {
  readonly text: string;
  readonly isText: boolean;
}

export interface Table {
  /** Column names; missing for an array of arrays, which has no header. */
  readonly header?: readonly string[];
  readonly rows: readonly (readonly TableCell[])[];
}

const EMPTY: TableCell = { text: '', isText: false };

/**
 * Turns a tree into rows for a delimited text (spec E8): an array of objects (columns in
 * the order they first appear; nested objects flattened into `a.b`), an array of arrays, an
 * array of plain values (one `value` column) or one object (one row). Anything else is
 * refused: « Un tableau est attendu pour écrire du CSV. »
 * @throws DataError `not-tabular`.
 */
export function shapeTable(tree: ValueNode, losses: LossLog): Table {
  if (tree.kind === 'object') {
    return objectRows([tree], losses);
  }
  if (tree.kind !== 'array') {
    throw new DataError('not-tabular');
  }
  const items = tree.items;
  if (items.length === 0) return { header: [], rows: [] };
  if (items.every((item) => item.kind === 'object')) return objectRows(items, losses);
  if (items.every((item) => item.kind === 'array')) {
    return {
      rows: (items as JsonArray[]).map((item) => item.items.map((cell) => plainCell(cell, losses))),
    };
  }
  if (items.every((item) => item.kind !== 'object' && item.kind !== 'array')) {
    return { header: ['value'], rows: items.map((item) => [plainCell(item, losses)]) };
  }
  throw new DataError('not-tabular');
}

function objectRows(items: readonly ValueNode[], losses: LossLog): Table {
  const columns = new Map<string, number>();
  const nested = new Set<string>();
  const flatRows = items.map((item) => {
    const row = new Map<string, ValueNode>();
    flatten(item, '', row, nested);
    for (const key of row.keys()) {
      if (!columns.has(key)) columns.set(key, columns.size);
    }
    return row;
  });
  for (const path of nested) losses.add('structure-flattened', { where: path });
  const header = [...columns.keys()];
  const rows = flatRows.map((row) =>
    header.map((key) => {
      const value = row.get(key);
      return value === undefined ? EMPTY : plainCell(value, losses);
    }),
  );
  return { header, rows };
}

/** Nested objects and arrays become `a.b` and `tags.0` columns; empty ones stay as values. */
function flatten(
  node: ValueNode,
  prefix: string,
  row: Map<string, ValueNode>,
  nested: Set<string>,
): void {
  const children: (readonly [string, ValueNode])[] =
    node.kind === 'object'
      ? node.entries.map((entry) => [entry.key, entry.value] as const)
      : node.kind === 'array'
        ? node.items.map((item, index) => [String(index), item] as const)
        : [];
  if (prefix !== '' && children.length === 0) {
    row.set(prefix, node);
    return;
  }
  if (prefix !== '') nested.add(prefix);
  for (const [key, value] of children) {
    const path = prefix === '' ? key : `${prefix}.${key}`;
    if (value.kind === 'object' || value.kind === 'array') {
      flatten(value, path, row, nested);
    } else {
      row.set(path, value);
    }
  }
}

function plainCell(node: JsonNode, losses: LossLog): TableCell {
  switch (node.kind) {
    case 'string':
      return { text: node.value, isText: true };
    case 'number':
      return { text: node.raw, isText: false };
    case 'boolean':
      return { text: node.value ? 'true' : 'false', isText: false };
    case 'null':
      losses.add('null-as-empty');
      return EMPTY;
    default:
      // A container in an array of arrays, or an empty one: its JSON text.
      if (node.kind === 'object' ? node.entries.length > 0 : node.items.length > 0) {
        losses.add('structure-flattened');
      }
      return { text: printJson(safeJsonTree(node)), isText: true };
  }
}
