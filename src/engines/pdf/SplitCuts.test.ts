import { PageSelection } from './PageSelection';
import { SplitCuts } from './SplitCuts';

function parts(...groups: number[][]): { selection: PageSelection }[] {
  return groups.map((group) => ({ selection: PageSelection.of(group) }));
}

describe('SplitCuts', () => {
  it('finds where a split in order cuts the pages', () => {
    const cuts = SplitCuts.fromParts(parts([0, 1, 2, 3], [4, 5, 6, 7], [8, 9]), 10);

    expect(cuts?.positions).toEqual([4, 8]);
  });

  it('cannot show a split whose parts are out of order, overlap, leave gaps or holes', () => {
    expect(SplitCuts.fromParts(parts([7], [0, 1, 2]), 8)).toBeUndefined();
    expect(SplitCuts.fromParts(parts([0, 1, 2], [2, 3]), 4)).toBeUndefined();
    expect(SplitCuts.fromParts(parts([0, 1], [3]), 4)).toBeUndefined();
    expect(SplitCuts.fromParts(parts([1, 2, 3]), 4)).toBeUndefined();
    expect(SplitCuts.fromParts(parts([0, 2]), 3)).toBeUndefined();
    expect(SplitCuts.fromParts(parts([0, 1]), 3)).toBeUndefined();
  });

  it('sees no cut in a split of a single part', () => {
    expect(SplitCuts.fromParts(parts([0, 1, 2]), 3)?.positions).toEqual([]);
    expect(SplitCuts.none().positions).toEqual([]);
  });

  it('adds a cut before a page, or takes it away', () => {
    const cuts = SplitCuts.fromParts(parts([0, 1, 2, 3], [4, 5]), 6);

    expect(cuts?.toggle(2).positions).toEqual([2, 4]);
    expect(cuts?.toggle(4).positions).toEqual([]);
    expect(cuts?.has(4)).toBe(true);
    expect(cuts?.has(2)).toBe(false);
  });

  it('refuses a cut before the first page or past the last one', () => {
    expect(() => SplitCuts.none().toggle(0)).toThrow(RangeError);
    expect(() => SplitCuts.none().toggle(1.5)).toThrow(RangeError);
  });

  it('writes the cuts as the ranges a person would type', () => {
    const cuts = SplitCuts.fromParts(parts([0, 1, 2, 3], [4, 5, 6, 7], [8, 9]), 10);

    expect(cuts?.toggle(2).toRanges(10)).toBe('1-2, 3-4, 5-8, 9-10');
    expect(SplitCuts.none().toggle(1).toRanges(2)).toBe('1, 2');
    expect(SplitCuts.none().toRanges(3)).toBe('1-3');
  });

  it('forgets the cuts that fall past the end of a shorter document', () => {
    expect(SplitCuts.none().toggle(5).toRanges(3)).toBe('1-3');
  });
});
