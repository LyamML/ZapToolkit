import type { DiffBlock, DiffLine, TextDiff } from './TextDiff';

/** Unchanged lines hidden behind one row, until it is opened. */
export interface FoldRow {
  readonly kind: 'fold';
  /** The same for a fold from one layout to the next: what `expanded` holds. */
  readonly id: number;
  readonly count: number;
}

/** A row of the side by side view: the old line on the left, the new one on the right. */
export type SplitRow =
  | { readonly kind: 'same'; readonly old: DiffLine; readonly new: DiffLine }
  /** One side may be missing: a line removed or added. */
  | { readonly kind: 'change'; readonly old?: DiffLine; readonly new?: DiffLine }
  | FoldRow;

/** A row of the unified view: one column, removed lines before added ones. */
export type UnifiedRow =
  | { readonly kind: 'same'; readonly old: DiffLine; readonly new: DiffLine }
  | { readonly kind: 'removed'; readonly old: DiffLine }
  | { readonly kind: 'added'; readonly new: DiffLine }
  | FoldRow;

export interface Folding {
  /** Unchanged lines kept in sight before and after each change. */
  readonly context: number;
  /** Folds opened by the user. */
  readonly expanded: ReadonlySet<number>;
}

/** Fewer unchanged lines than this out of sight are not worth a fold. */
const MIN_FOLD = 2;

export function splitRows(diff: TextDiff, folding: Folding): SplitRow[] {
  return layout<SplitRow>(diff, folding, (block) => {
    const rows: SplitRow[] = [];
    for (let k = 0; k < Math.max(block.old.length, block.new.length); k++) {
      const [old, added] = [block.old[k], block.new[k]];
      rows.push({
        kind: 'change',
        ...(old === undefined ? {} : { old }),
        ...(added === undefined ? {} : { new: added }),
      });
    }
    return rows;
  });
}

export function unifiedRows(diff: TextDiff, folding: Folding): UnifiedRow[] {
  return layout<UnifiedRow>(diff, folding, (block) => [
    ...block.old.map((old) => ({ kind: 'removed' as const, old })),
    ...block.new.map((line) => ({ kind: 'added' as const, new: line })),
  ]);
}

/** The rows of every block; the unchanged ones far from a change folded, unless opened. */
function layout<Row>(
  diff: TextDiff,
  folding: Folding,
  changeRows: (block: DiffBlock) => Row[],
): (Row | FoldRow)[] {
  const rows: (Row | FoldRow)[] = [];
  const { blocks } = diff;
  blocks.forEach((block, id) => {
    if (block.kind === 'change') {
      rows.push(...changeRows(block));
      return;
    }
    const same = (k: number): Row | FoldRow =>
      ({ kind: 'same', old: block.old[k], new: block.new[k] }) as Row;
    const length = block.old.length;
    const head = id > 0 ? folding.context : 0;
    const tail = id < blocks.length - 1 ? folding.context : 0;
    const hidden = length - head - tail;
    if (hidden < MIN_FOLD || folding.expanded.has(id)) {
      for (let k = 0; k < length; k++) rows.push(same(k));
      return;
    }
    for (let k = 0; k < head; k++) rows.push(same(k));
    rows.push({ kind: 'fold', id, count: hidden });
    for (let k = length - tail; k < length; k++) rows.push(same(k));
  });
  return rows;
}
