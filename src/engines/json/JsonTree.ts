import { JSON_LIMITS } from './JsonLimits';
import { childrenOf, isContainer, sizeOf, type JsonNode } from './JsonNode';
import { normalizedPath, type PathStep } from './JsonPaths';
import { compareKeys } from './JsonPrinter';

/** A line of the tree: a value, or the "more" line that ends a long object or array. */
export type TreeRow = TreeValueRow | TreeMoreRow;

interface RowBase {
  /** Stable and unique: the normalized path, `#2` after a key written again (`/more` for a "more" line). */
  readonly id: string;
  /** 0 for the root. */
  readonly depth: number;
  /** Place among the lines of the same parent, from 1, and how many there are. */
  readonly position: number;
  readonly setSize: number;
}

export interface TreeValueRow extends RowBase {
  readonly kind: 'value';
  readonly node: JsonNode;
  readonly location: readonly PathStep[];
  /** The key or index that leads to this value; none for the root. */
  readonly step?: PathStep;
  readonly expanded: boolean;
}

export interface TreeMoreRow extends RowBase {
  readonly kind: 'more';
  /** Id of the object or array this line belongs to. */
  readonly parentId: string;
  /** Children not shown yet. */
  readonly hidden: number;
  /** Whether "show all" can show them all (5 000 at most). */
  readonly canShowAll: boolean;
}

export interface TreeView {
  /** Ids of the objects and arrays that are open. */
  readonly expanded: ReadonlySet<string>;
  /** Children shown per object or array, when more than the first page. */
  readonly shown: ReadonlyMap<string, number>;
  /** Keys from A to Z, on screen only. */
  readonly sortKeys: boolean;
}

const ROOT_ID = '$';

/** The id of the value at a path (a key written twice adds `#2` to its own line). */
export function rowId(location: readonly PathStep[]): string {
  return normalizedPath(location);
}

/** A child with the id of its line. */
type Child = readonly [PathStep, JsonNode, string];

/**
 * The children of a container, each with its id: the parent's id and the normalized step,
 * plus `#2`, `#3`… for a key written again in the same object, so ids stay unique.
 */
function childrenWithIds(node: JsonNode, parentId: string): Child[] {
  const seen = new Map<PathStep, number>();
  return childrenOf(node).map(([step, child]) => {
    const count = (seen.get(step) ?? 0) + 1;
    seen.set(step, count);
    const own = `${parentId}${normalizedPath([step]).slice(1)}`;
    return [step, child, count === 1 ? own : `${own}#${String(count)}`] as const;
  });
}

function orderedChildren(node: JsonNode, parentId: string, sortKeys: boolean): readonly Child[] {
  const children = childrenWithIds(node, parentId);
  if (!sortKeys || node.kind !== 'object') {
    return children;
  }
  return children.sort(([a], [b]) => compareKeys(String(a), String(b)));
}

/**
 * The read-only tree of the workshop (spec 2.2), as the list of lines on screen. Long
 * objects and arrays show 100 children, then 100 more on demand, 5 000 at most at once.
 */
export class JsonTree {
  constructor(private readonly root: JsonNode) {}

  /** Opened at first: the root and two levels under it. */
  initialExpanded(): Set<string> {
    const ids = new Set<string>();
    this.walk(this.root, [], ROOT_ID, 0, (node, _location, id, depth) => {
      if (depth < 2 && isContainer(node)) {
        ids.add(id);
        return true;
      }
      return false;
    });
    return ids;
  }

  /** Every object and array reachable within the pages shown: "expand all". */
  allContainers(view: Pick<TreeView, 'shown'>): Set<string> {
    const ids = new Set<string>();
    this.walk(
      this.root,
      [],
      ROOT_ID,
      0,
      (node, _location, id) => {
        if (!isContainer(node)) {
          return false;
        }
        ids.add(id);
        return true;
      },
      view.shown,
    );
    return ids;
  }

  rows(view: TreeView): TreeRow[] {
    const rows: TreeRow[] = [];
    this.collect(this.root, [], ROOT_ID, undefined, 0, { position: 1, setSize: 1 }, view, rows);
    return rows;
  }

  /** How many children of a container are on screen. */
  static visibleCount(size: number, id: string, shown: ReadonlyMap<string, number>): number {
    return Math.min(size, shown.get(id) ?? JSON_LIMITS.treePage);
  }

  private collect(
    node: JsonNode,
    location: readonly PathStep[],
    id: string,
    step: PathStep | undefined,
    depth: number,
    place: { position: number; setSize: number },
    view: TreeView,
    rows: TreeRow[],
  ): void {
    const expanded = isContainer(node) && view.expanded.has(id);
    rows.push({
      kind: 'value',
      id,
      depth,
      ...place,
      node,
      location,
      ...(step === undefined ? {} : { step }),
      expanded,
    });
    if (!expanded) {
      return;
    }
    const children = orderedChildren(node, id, view.sortKeys);
    const visible = JsonTree.visibleCount(children.length, id, view.shown);
    const hidden = children.length - visible;
    const setSize = visible + (hidden > 0 ? 1 : 0);
    children.slice(0, visible).forEach(([childStep, child, childId], index) => {
      this.collect(
        child,
        [...location, childStep],
        childId,
        childStep,
        depth + 1,
        { position: index + 1, setSize },
        view,
        rows,
      );
    });
    if (hidden > 0) {
      rows.push({
        kind: 'more',
        id: `${id}/more`,
        parentId: id,
        depth: depth + 1,
        position: setSize,
        setSize,
        hidden,
        canShowAll: children.length <= JSON_LIMITS.treeShowAll,
      });
    }
  }

  /** Visits values depth first; `enter` says whether to go into a container. */
  private walk(
    node: JsonNode,
    location: readonly PathStep[],
    id: string,
    depth: number,
    enter: (node: JsonNode, location: readonly PathStep[], id: string, depth: number) => boolean,
    shown: ReadonlyMap<string, number> = new Map(),
  ): void {
    if (!enter(node, location, id, depth)) {
      return;
    }
    const visible = JsonTree.visibleCount(sizeOf(node), id, shown);
    for (const [step, child, childId] of childrenWithIds(node, id).slice(0, visible)) {
      this.walk(child, [...location, step], childId, depth + 1, enter, shown);
    }
  }
}
