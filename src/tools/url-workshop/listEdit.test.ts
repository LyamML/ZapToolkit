import { movedBy, removedAt, replacedAt } from './listEdit';

describe('listEdit', () => {
  it('moves an item one place, and stops at the ends', () => {
    expect(movedBy(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(movedBy(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(movedBy(['a', 'b', 'c'], 0, -1)).toEqual(['a', 'b', 'c']);
    expect(movedBy(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
  });

  it('removes and replaces without touching the original', () => {
    const list = ['a', 'b', 'c'] as const;
    expect(removedAt(list, 1)).toEqual(['a', 'c']);
    expect(replacedAt(list, 2, 'z')).toEqual(['a', 'b', 'z']);
    expect(list).toEqual(['a', 'b', 'c']);
  });
});
