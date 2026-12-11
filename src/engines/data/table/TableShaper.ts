import type { JsonArray, JsonNode } from '../../json/JsonNode';
import { printJson } from '../../json/JsonPrinter';
import { DataError } from '../DataError';
import type { DataLimits } from '../DataLimits';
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
 * refused: « Un tableau est attendu pour écrire du CSV. », and so is a table with no column.
 * The size of the table is checked before any row is built (spec E5).
 * @throws DataError `not-tabular`, `too-many-columns`, `too-many-cells`.
 */
export function shapeTable(tree: ValueNode, losses: LossLog, limits: TableLimits): Table {
  if (tree.kind === 'object') {
    return objectRows([tree], losses, limits);
  }
  if (tree.kind !== 'array') {
    throw new DataError('not-tabular');
  }
  const items = tree.items;
  if (items.length === 0) return { header: [], rows: [] };
  if (items.every((item) => item.kind === 'object')) return objectRows(items, losses, limits);
  if (items.every((item) => item.kind === 'array')) {
    const arrays = items as JsonArray[];
    const width = arrays.reduce((widest, item) => Math.max(widest, item.items.length), 0);
    checkSize(arrays.length, width, limits);
    return { rows: arrays.map((item) => item.items.map((cell) => plainCell(cell, losses))) };
  }
  if (items.every((item) => item.kind !== 'object' && item.kind !== 'array')) {
    return { header: ['value'], rows: items.map((item) => [plainCell(item, losses)]) };
  }
  throw new DataError('not-tabular');
}

/** The limits a table is checked against. */
export type TableLimits = Pick<DataLimits, 'maxCells' | 'maxColumns'>;

/**
 * Rows × columns, before the rows are built: a sparse array of objects with one new key per
 * object would otherwise build a square of empty cells.
 */
function checkSize(rows: number, columns: number, limits: TableLimits): void {
  if (columns === 0) throw new DataError('not-tabular');
  if (columns > limits.maxColumns) {
    throw new DataError('too-many-columns', { limit: limits.maxColumns });
  }
  if (rows * columns > limits.maxCells) {
    throw new DataError('too-many-cells', { limit: limits.maxCells });
  }
}

function objectRows(items: readonly ValueNode[], losses: LossLog, limits: TableLimits): Table {
  const columns = new Map<string, number>();
  const nested = new Set<string>();
  const flatRows = items.map((item) => {
    const row = new Map<string, ValueNode>();
    flatten(item, '', row, nested, losses);
    for (const key of row.keys()) {
      if (!columns.has(key)) columns.set(key, columns.size);
    }
    if (columns.size > limits.maxColumns) {
      throw new DataError('too-many-columns', { limit: limits.maxColumns });
    }
    return row;
  });
  checkSize(items.length, columns.size, limits);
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
  losses: LossLog,
): void {
  const children: (readonly [string, ValueNode])[] =
    node.kind === 'object'
      ? node.entries.map((entry) => [entry.key, entry.value] as const)
      : node.kind === 'array'
        ? node.items.map((item, index) => [String(index), item] as const)
        : [];
  if (prefix !== '' && children.length === 0) {
    setCell(row, prefix, node, losses);
    return;
  }
  if (prefix !== '') nested.add(prefix);
  for (const [key, value] of children) {
    const path = prefix === '' ? key : `${prefix}.${key}`;
    if (value.kind === 'object' || value.kind === 'array') {
      flatten(value, path, row, nested, losses);
    } else {
      setCell(row, path, value, losses);
    }
  }
}

/**
 * A cell of a row; a flattened path that meets a dotted key (`"a.b"` and `{"a":{"b"}}`)
 * takes the next free name, `a.b_2`, like a repeated column of a CSV.
 */
function setCell(
  row: Map<string, ValueNode>,
  path: string,
  value: ValueNode,
  losses: LossLog,
): void {
  if (!row.has(path)) {
    row.set(path, value);
    return;
  }
  let suffix = 2;
  while (row.has(`${path}_${String(suffix)}`)) suffix += 1;
  const name = `${path}_${String(suffix)}`;
  losses.add('duplicate-key', { item: path, where: name });
  row.set(name, value);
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
