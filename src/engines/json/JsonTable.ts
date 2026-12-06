import { JSON_LIMITS } from './JsonLimits';
import { childrenOf, isContainer, nodeAt, type JsonNode, type JsonObject } from './JsonNode';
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
  /** Where the array is in the text, to select it there. */
  readonly range: { readonly offset: number; readonly length: number };
}

/**
 * The read-only table of the workshop (spec A12): the first array of objects found, breadth
 * first, one row per object. Texts are shown without quotes; nested arrays as compact JSON.
 */
export function tableOf(root: JsonNode): JsonTableData | undefined {
  const queue: { node: JsonNode; location: PathStep[] }[] = [{ node: root, location: [] }];
  // Read in place (no `shift`), and only objects and arrays are queued, a bounded number.
  for (const { node, location } of queue) {
    const objects = objectsOf(node);
    if (objects !== undefined) {
      return build(objects, node, location);
    }
    for (const [step, child] of childrenOf(node)) {
      if (isContainer(child) && queue.length < JSON_LIMITS.tableScan) {
        queue.push({ node: child, location: [...location, step] });
      }
    }
  }
  return undefined;
}

/**
 * The table of the array at a path, chosen in the tree (spec A12); `undefined` when there is
 * nothing there, or not a non-empty array of objects.
 */
export function tableAt(root: JsonNode, location: readonly PathStep[]): JsonTableData | undefined {
  const node = nodeAt(root, location);
  const objects = node === undefined ? undefined : objectsOf(node);
  return node === undefined || objects === undefined ? undefined : build(objects, node, location);
}

/** The items of a non-empty array whose items are all objects. */
function objectsOf(node: JsonNode): readonly JsonObject[] | undefined {
  if (node.kind !== 'array' || node.items.length === 0) {
    return undefined;
  }
  const objects = node.items.filter((item): item is JsonObject => item.kind === 'object');
  return objects.length === node.items.length ? objects : undefined;
}

function build(
  objects: readonly JsonObject[],
  array: JsonNode,
  location: readonly PathStep[],
): JsonTableData {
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
    range: { offset: array.offset, length: array.length },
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
