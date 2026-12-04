import { PageSelection } from './PageSelection';

describe('PageSelection', () => {
  it('is empty by default', () => {
    const selection = PageSelection.empty();

    expect(selection.isEmpty).toBe(true);
    expect(selection.size).toBe(0);
  });

  it('keeps positions sorted and without duplicates', () => {
    const selection = PageSelection.of([4, 1, 4, 0]);

    expect(selection.positions).toEqual([0, 1, 4]);
    expect(selection.has(4)).toBe(true);
    expect(selection.has(2)).toBe(false);
  });

  it('selects every position of a sequence', () => {
    expect(PageSelection.all(3).positions).toEqual([0, 1, 2]);
  });

  it('selects a span in either direction', () => {
    expect(PageSelection.span(5, 2).positions).toEqual([2, 3, 4, 5]);
  });

  it('toggles a position without changing the original', () => {
    const selection = PageSelection.of([1]);

    expect(selection.toggle(2).positions).toEqual([1, 2]);
    expect(selection.toggle(1).positions).toEqual([]);
    expect(selection.positions).toEqual([1]);
  });

  it('merges with another selection', () => {
    expect(PageSelection.of([0]).union(PageSelection.of([3])).positions).toEqual([0, 3]);
  });

  it('describes itself with page numbers, grouping consecutive pages', () => {
    expect(PageSelection.of([0, 1, 2, 6, 8, 9]).toLabel()).toBe('1-3, 7, 9-10');
    expect(PageSelection.empty().toLabel()).toBe('');
  });

  it('rejects negative or fractional positions', () => {
    expect(() => PageSelection.of([-1])).toThrow(RangeError);
    expect(() => PageSelection.of([0.5])).toThrow(RangeError);
  });
});
