import { PageRef, type PageRefData } from './PageRef';
import type { PageSelection } from './PageSelection';

/**
 * The ordered list of pages the user is building, possibly from several source documents.
 *
 * Every operation of the organiser (move, rotate, extract, delete, reverse…) is a pure
 * transformation that returns a new sequence; the original is never changed. This is what
 * makes undo and redo trivial, and lets the whole model be tested without any PDF.
 */
export class PageSequence {
  private constructor(private readonly items: readonly PageRef[]) {}

  static empty(): PageSequence {
    return new PageSequence([]);
  }

  /** Every page of a source document, in their original order. */
  static fromSource(sourceId: string, pageCount: number): PageSequence {
    if (!Number.isInteger(pageCount) || pageCount < 0) {
      throw new RangeError(`A page count must be a whole number ≥ 0, got ${String(pageCount)}`);
    }
    return new PageSequence(Array.from({ length: pageCount }, (_, i) => PageRef.of(sourceId, i)));
  }

  static fromData(data: readonly PageRefData[]): PageSequence {
    return new PageSequence(data.map((page) => PageRef.fromData(page)));
  }

  get pages(): readonly PageRef[] {
    return this.items;
  }

  get length(): number {
    return this.items.length;
  }

  get isEmpty(): boolean {
    return this.items.length === 0;
  }

  at(position: number): PageRef | undefined {
    return this.items[position];
  }

  toData(): PageRefData[] {
    return this.items.map((page) => page.toData());
  }

  /** Adds the pages of `other` at the end; a page already present becomes a new copy. */
  append(other: PageSequence): PageSequence {
    const items = [...this.items];
    for (const page of other.items) {
      items.push(unique(items, page));
    }
    return new PageSequence(items);
  }

  /** Puts `page` at position `at` (0 to length); it becomes a new copy if already present. */
  insert(page: PageRef, at: number): PageSequence {
    if (!Number.isInteger(at) || at < 0 || at > this.items.length) {
      throw new RangeError(
        `Cannot insert at ${String(at)} in a sequence of ${String(this.items.length)} pages`,
      );
    }
    const items = [...this.items];
    items.splice(at, 0, unique(items, page));
    return new PageSequence(items);
  }

  /** Puts a copy of each selected page right after it, rotation included. */
  duplicate(selection: PageSelection): PageSequence {
    const items: PageRef[] = [];
    this.items.forEach((page, position) => {
      items.push(page);
      if (selection.has(position)) {
        items.push(page.withCopy(nextCopy([...this.items, ...items], page)));
      }
    });
    return new PageSequence(items);
  }

  /** Moves one page so that it ends up at position `to`. */
  move(from: number, to: number): PageSequence {
    this.assertPosition(from);
    this.assertPosition(to);
    const items = [...this.items];
    const [page] = items.splice(from, 1);
    if (page !== undefined) {
      items.splice(to, 0, page);
    }
    return new PageSequence(items);
  }

  /**
   * Moves every selected page one step earlier (`-1`) or later (`1`).
   * A page already at the edge, or blocked by another selected page, stays put.
   */
  shift(selection: PageSelection, direction: -1 | 1): PageSequence {
    const items = [...this.items];
    const selected = items.map((_, position) => selection.has(position));
    const order = direction === -1 ? items.keys() : [...items.keys()].reverse();
    for (const position of order) {
      const target = position + direction;
      const canSwap = target >= 0 && target < items.length && selected[target] === false;
      if (selected[position] === true && canSwap) {
        swap(items, position, target);
        swap(selected, position, target);
      }
    }
    return new PageSequence(items);
  }

  /** Puts the selected pages first, in their order. */
  moveToStart(selection: PageSelection): PageSequence {
    return new PageSequence([...this.keep(selection).items, ...this.remove(selection).items]);
  }

  /** Puts the selected pages last, in their order. */
  moveToEnd(selection: PageSelection): PageSequence {
    return new PageSequence([...this.remove(selection).items, ...this.keep(selection).items]);
  }

  rotate(selection: PageSelection, quarterTurns: number): PageSequence {
    return new PageSequence(
      this.items.map((page, position) =>
        selection.has(position) ? page.rotated(quarterTurns) : page,
      ),
    );
  }

  /** Keeps only the selected pages (extract). */
  keep(selection: PageSelection): PageSequence {
    return new PageSequence(this.items.filter((_, position) => selection.has(position)));
  }

  /** Removes the selected pages (delete pages). */
  remove(selection: PageSelection): PageSequence {
    return new PageSequence(this.items.filter((_, position) => !selection.has(position)));
  }

  reverse(): PageSequence {
    return new PageSequence([...this.items].reverse());
  }

  /** Indexes of the pages of a source that appear in the sequence. */
  usedPageIndexes(sourceId: string): Set<number> {
    return new Set(
      this.items.filter((page) => page.sourceId === sourceId).map((page) => page.pageIndex),
    );
  }

  /** The source documents used, in order of first appearance; blank pages have none. */
  sourceIds(): string[] {
    return [...new Set(this.items.filter((page) => !page.isBlank).map((page) => page.sourceId))];
  }

  /**
   * Regroups pages by source document, sources in the given order (merge).
   * Sources missing from `order` follow, in their current order.
   */
  reorderSources(order: readonly string[]): PageSequence {
    const ranked = [...new Set([...order, ...this.sourceIds()])];
    return new PageSequence(
      ranked.flatMap((sourceId) => this.items.filter((page) => page.sourceId === sourceId)),
    );
  }

  /** Removes every page of a source; with the last file go the blank pages, now alone. */
  removeSource(sourceId: string): PageSequence {
    const left = this.items.filter((page) => page.sourceId !== sourceId);
    return left.every((page) => page.isBlank) ? PageSequence.empty() : new PageSequence(left);
  }

  private assertPosition(position: number): void {
    if (!Number.isInteger(position) || position < 0 || position >= this.items.length) {
      throw new RangeError(
        `Position ${String(position)} is outside a sequence of ${String(this.items.length)} pages`,
      );
    }
  }
}

/** The page itself if its key is free in `items`, a new copy of it otherwise. */
function unique(items: readonly PageRef[], page: PageRef): PageRef {
  return items.some((other) => other.key === page.key)
    ? page.withCopy(nextCopy(items, page))
    : page;
}

function nextCopy(items: readonly PageRef[], page: PageRef): number {
  const copies = items.filter((other) => other.origin === page.origin).map((other) => other.copy);
  return Math.max(-1, ...copies) + 1;
}

function swap(items: unknown[], a: number, b: number): void {
  [items[a], items[b]] = [items[b], items[a]];
}
