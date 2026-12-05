import { PageSelection } from './PageSelection';
import { PageSequence } from './PageSequence';
import { SplitPlanner } from './SplitPlanner';

const planner = new SplitPlanner();
const sevenPages = PageSequence.fromSource('a', 7);

function pageNumbers(sequence: PageSequence): number[] {
  return sequence.pages.map((page) => page.pageIndex + 1);
}

describe('SplitPlanner', () => {
  it('cuts one part per range, labelled with its pages', () => {
    const parts = planner.byRanges(sevenPages, [
      PageSelection.of([0, 1, 2]),
      PageSelection.of([6]),
    ]);

    expect(parts.map((part) => pageNumbers(part.sequence))).toEqual([[1, 2, 3], [7]]);
    expect(parts.map((part) => part.label)).toEqual(['1-3', '7']);
  });

  it('cuts every N pages, the last part holding what is left', () => {
    const parts = planner.everyNPages(sevenPages, 3);

    expect(parts.map((part) => pageNumbers(part.sequence))).toEqual([[1, 2, 3], [4, 5, 6], [7]]);
    expect(parts.map((part) => part.label)).toEqual(['1-3', '4-6', '7']);
  });

  it('cuts page by page', () => {
    expect(planner.eachPage(sevenPages)).toHaveLength(7);
  });

  it('rejects a step that is not a positive whole number', () => {
    expect(() => planner.everyNPages(sevenPages, 0)).toThrow(RangeError);
    expect(() => planner.everyNPages(sevenPages, 2.5)).toThrow(RangeError);
  });

  it('returns no part for an empty sequence', () => {
    expect(planner.eachPage(PageSequence.empty())).toEqual([]);
  });

  it('keeps the positions of each part, to show them on the pages', () => {
    const parts = planner.everyNPages(sevenPages, 3);

    expect(parts.map((part) => part.selection.positions)).toEqual([[0, 1, 2], [3, 4, 5], [6]]);
  });
});
