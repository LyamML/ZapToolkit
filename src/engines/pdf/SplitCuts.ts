import type { PageSelection } from './PageSelection';

/**
 * Where a split cuts a sequence: the positions of the pages that start a new part, the
 * first page excepted. Immutable. Lets the organiser draw a split on the pages, and turn
 * a cut made by hand back into the ranges a person would type ("1-2, 3-4, 5-8").
 */
export class SplitCuts {
  private constructor(private readonly sorted: readonly number[]) {}

  static none(): SplitCuts {
    return new SplitCuts([]);
  }

  /**
   * The cuts of parts that follow each other and cover the whole sequence, each in one
   * piece; undefined for any other split (out of order, overlapping, with gaps).
   */
  static fromParts(
    parts: readonly { readonly selection: PageSelection }[],
    length: number,
  ): SplitCuts | undefined {
    const cuts: number[] = [];
    let next = 0;
    for (const { selection } of parts) {
      const positions = selection.positions;
      const inOnePiece = positions.every((position, index) => position === next + index);
      if (positions.length === 0 || !inOnePiece) {
        return undefined;
      }
      if (next > 0) {
        cuts.push(next);
      }
      next += positions.length;
    }
    return next === length ? new SplitCuts(cuts) : undefined;
  }

  get positions(): readonly number[] {
    return this.sorted;
  }

  has(position: number): boolean {
    return this.sorted.includes(position);
  }

  /** Cuts before the page at `position`, or takes that cut away. */
  toggle(position: number): SplitCuts {
    if (!Number.isInteger(position) || position < 1) {
      throw new RangeError(`A cut goes before a page after the first, got ${String(position)}`);
    }
    return this.has(position)
      ? new SplitCuts(this.sorted.filter((cut) => cut !== position))
      : new SplitCuts([...this.sorted, position].sort((a, b) => a - b));
  }

  /** "1-2, 3-4, 5-8, 9-10" for a sequence of `length` pages. */
  toRanges(length: number): string {
    const starts = [0, ...this.sorted.filter((cut) => cut < length)];
    return starts
      .map((start, index) => {
        const end = (starts[index + 1] ?? length) - 1;
        return start === end ? String(start + 1) : `${String(start + 1)}-${String(end + 1)}`;
      })
      .join(', ');
  }
}
