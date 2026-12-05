import { PageSelection } from './PageSelection';
import type { PageSequence } from './PageSequence';

/** One output document of a split, with the page numbers it covers ("1-3"). */
export interface SplitPart {
  readonly sequence: PageSequence;
  readonly label: string;
  /** The positions of its pages in the whole sequence. */
  readonly selection: PageSelection;
}

/** Cuts a page sequence into several documents. */
export class SplitPlanner {
  /** One part per range, in the given order. */
  byRanges(sequence: PageSequence, groups: readonly PageSelection[]): SplitPart[] {
    return groups.map((group) => ({
      sequence: sequence.keep(group),
      label: group.toLabel(),
      selection: group,
    }));
  }

  /** A part every `size` pages; the last part holds what is left. */
  everyNPages(sequence: PageSequence, size: number): SplitPart[] {
    if (!Number.isInteger(size) || size < 1) {
      throw new RangeError(`A part must hold a whole number ≥ 1 of pages, got ${String(size)}`);
    }
    const groups: PageSelection[] = [];
    for (let start = 0; start < sequence.length; start += size) {
      groups.push(PageSelection.span(start, Math.min(start + size, sequence.length) - 1));
    }
    return this.byRanges(sequence, groups);
  }

  /** One part per page. */
  eachPage(sequence: PageSequence): SplitPart[] {
    return this.everyNPages(sequence, 1);
  }
}
