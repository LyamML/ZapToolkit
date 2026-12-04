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

  append(other: PageSequence): PageSequence {
    return new PageSequence([...this.items, ...other.items]);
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

  /** Keeps the 1st, 3rd, 5th… pages of the sequence. */
  oddPages(): PageSequence {
    return new PageSequence(this.items.filter((_, position) => position % 2 === 0));
  }

  /** Keeps the 2nd, 4th, 6th… pages of the sequence. */
  evenPages(): PageSequence {
    return new PageSequence(this.items.filter((_, position) => position % 2 === 1));
  }

  /** The source documents used, in order of first appearance. */
  sourceIds(): string[] {
    return [...new Set(this.items.map((page) => page.sourceId))];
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

  removeSource(sourceId: string): PageSequence {
    return new PageSequence(this.items.filter((page) => page.sourceId !== sourceId));
  }

  private assertPosition(position: number): void {
    if (!Number.isInteger(position) || position < 0 || position >= this.items.length) {
      throw new RangeError(
        `Position ${String(position)} is outside a sequence of ${String(this.items.length)} pages`,
      );
    }
  }
}

function swap(items: unknown[], a: number, b: number): void {
  [items[a], items[b]] = [items[b], items[a]];
}
