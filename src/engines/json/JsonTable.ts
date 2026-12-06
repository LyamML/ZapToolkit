import { JSON_LIMITS } from './JsonLimits';
import { childrenOf, isContainer, type JsonNode, type JsonObject } from './JsonNode';
import type { PathStep } from './JsonPaths';
import { printJson } from './JsonPrinter';

/** A cell: its text, or nothing when the object has no such key. */
export type TableCell = string | undefined;

export interface JsonTableData {
  /** Where the array is in the document. */
  readonly location: readonly PathStep[];
  /** One column per key; nested keys as `author.name`. */
  readonly columns: readonly string[];
  /** At most 1 000 rows. */
  readonly rows: readonly (readonly TableCell[])[];
  /** Objects in the array, shown or not. */
  readonly total: number;
}

/**
 * The read-only table of the workshop (spec A12): the first array of objects found, breadth
 * first, one row per object. Texts are shown without quotes; nested arrays as compact JSON.
 */
export function tableOf(root: JsonNode): JsonTableData | undefined {
  const queue: { node: JsonNode; location: PathStep[] }[] = [{ node: root, location: [] }];
  // Read in place (no `shift`), and only objects and arrays are queued, a bounded number.
  for (const { node, location } of queue) {
    if (
      node.kind === 'array' &&
      node.items.length > 0 &&
      node.items.every((item) => item.kind === 'object')
    ) {
      return build(node.items, location);
    }
    for (const [step, child] of childrenOf(node)) {
      if (isContainer(child) && queue.length < JSON_LIMITS.tableScan) {
        queue.push({ node: child, location: [...location, step] });
      }
    }
  }
  return undefined;
}

function build(objects: readonly JsonObject[], location: readonly PathStep[]): JsonTableData {
  const shown = objects.slice(0, JSON_LIMITS.tableRows);
  const columns: string[] = [];
  const known = new Set<string>();
  const flatRows = shown.map((object) => {
    const cells = new Map<string, string>();
    flattenInto(object, '', cells);
    for (const key of cells.keys()) {
      if (!known.has(key)) {
        known.add(key);
        columns.push(key);
      }
    }
    return cells;
  });
  return {
    location,
    columns,
    rows: flatRows.map((cells) => columns.map((column) => cells.get(column))),
    total: objects.length,
  };
}

function flattenInto(object: JsonObject, prefix: string, cells: Map<string, string>): void {
  for (const { key, value } of object.entries) {
    const column = prefix === '' ? key : `${prefix}.${key}`;
    if (value.kind === 'object' && value.entries.length > 0) {
      flattenInto(value, column, cells);
    } else {
      cells.set(column, cellText(value));
    }
  }
}

function cellText(node: JsonNode): string {
  switch (node.kind) {
    case 'string':
      return node.value;
    case 'number':
      return node.raw;
    case 'boolean':
      return node.value ? 'true' : 'false';
    case 'null':
      return 'null';
    default:
      return printJson(node);
  }
}
