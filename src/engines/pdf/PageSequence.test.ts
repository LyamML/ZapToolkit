import { PageRef } from './PageRef';
import { PageSelection } from './PageSelection';
import { PageSequence } from './PageSequence';

/** Short description of a sequence, e.g. "a1 a2 b1@90". */
function describe_(sequence: PageSequence): string {
  return sequence.pages
    .map((page) => {
      const turn = page.rotation.degrees === 0 ? '' : `@${String(page.rotation.degrees)}`;
      return `${page.sourceId}${String(page.pageIndex + 1)}${turn}`;
    })
    .join(' ');
}

const twoFiles = PageSequence.fromSource('a', 3).append(PageSequence.fromSource('b', 2));

describe('PageSequence', () => {
  describe('creation', () => {
    it('lists every page of a source in order', () => {
      expect(describe_(PageSequence.fromSource('a', 3))).toBe('a1 a2 a3');
    });

    it('can be empty', () => {
      expect(PageSequence.empty().isEmpty).toBe(true);
      expect(PageSequence.empty().length).toBe(0);
    });

    it('appends another sequence at the end (merge)', () => {
      expect(describe_(twoFiles)).toBe('a1 a2 a3 b1 b2');
      expect(twoFiles.length).toBe(5);
    });

    it('rejects a negative page count', () => {
      expect(() => PageSequence.fromSource('a', -1)).toThrow(RangeError);
    });

    it('round-trips through plain data', () => {
      const sequence = twoFiles.rotate(PageSelection.of([1]), 1);

      expect(describe_(PageSequence.fromData(sequence.toData()))).toBe(describe_(sequence));
    });

    it('gives the page at a position', () => {
      expect(twoFiles.at(3)).toEqual(PageRef.of('b', 0));
      expect(twoFiles.at(9)).toBeUndefined();
    });
  });

  describe('move', () => {
    it('moves a page forward', () => {
      expect(describe_(twoFiles.move(0, 2))).toBe('a2 a3 a1 b1 b2');
    });

    it('moves a page backward', () => {
      expect(describe_(twoFiles.move(4, 0))).toBe('b2 a1 a2 a3 b1');
    });

    it('does not change the original sequence', () => {
      twoFiles.move(0, 4);

      expect(describe_(twoFiles)).toBe('a1 a2 a3 b1 b2');
    });

    it('rejects positions outside the sequence', () => {
      expect(() => twoFiles.move(5, 0)).toThrow(RangeError);
      expect(() => twoFiles.move(0, -1)).toThrow(RangeError);
    });
  });

  describe('shift', () => {
    it('moves the selected pages one step earlier, as a block', () => {
      expect(describe_(twoFiles.shift(PageSelection.of([2, 3]), -1))).toBe('a1 a3 b1 a2 b2');
    });

    it('moves the selected pages one step later', () => {
      expect(describe_(twoFiles.shift(PageSelection.of([0, 2]), 1))).toBe('a2 a1 b1 a3 b2');
    });

    it('leaves pages already at the edge where they are', () => {
      expect(describe_(twoFiles.shift(PageSelection.of([0, 1]), -1))).toBe('a1 a2 a3 b1 b2');
      expect(describe_(twoFiles.shift(PageSelection.of([4]), 1))).toBe('a1 a2 a3 b1 b2');
    });
  });

  describe('rotate', () => {
    it('turns only the selected pages', () => {
      expect(describe_(twoFiles.rotate(PageSelection.of([0, 4]), 1))).toBe('a1@90 a2 a3 b1 b2@90');
    });

    it('turns anticlockwise', () => {
      expect(describe_(twoFiles.rotate(PageSelection.of([1]), -1))).toBe('a1 a2@270 a3 b1 b2');
    });
  });

  describe('keep and remove (extract, delete pages)', () => {
    it('keeps only the selected pages', () => {
      expect(describe_(twoFiles.keep(PageSelection.of([0, 4])))).toBe('a1 b2');
    });

    it('removes the selected pages', () => {
      expect(describe_(twoFiles.remove(PageSelection.of([0, 4])))).toBe('a2 a3 b1');
    });

    it('ignores positions beyond the end', () => {
      expect(describe_(twoFiles.keep(PageSelection.of([1, 40])))).toBe('a2');
    });
  });

  describe('order', () => {
    it('reverses the sequence', () => {
      expect(describe_(twoFiles.reverse())).toBe('b2 b1 a3 a2 a1');
    });
  });

  describe('sources (merge)', () => {
    it('lists the sources in order of first appearance', () => {
      expect(twoFiles.sourceIds()).toEqual(['a', 'b']);
      expect(twoFiles.move(3, 0).sourceIds()).toEqual(['b', 'a']);
    });

    it('regroups pages by source in the given order', () => {
      const shuffled = twoFiles.move(3, 0);

      expect(describe_(shuffled.reorderSources(['a', 'b']))).toBe('a1 a2 a3 b1 b2');
      expect(describe_(twoFiles.reorderSources(['b', 'a']))).toBe('b1 b2 a1 a2 a3');
    });

    it('keeps sources missing from the given order at the end', () => {
      expect(describe_(twoFiles.reorderSources(['b']))).toBe('b1 b2 a1 a2 a3');
    });

    it('removes every page of a source', () => {
      expect(describe_(twoFiles.removeSource('a'))).toBe('b1 b2');
    });

    it('keeps the blank pages while a file is left, and drops them with the last file', () => {
      const withBlank = twoFiles.insert(PageRef.blank(), 1);

      expect(withBlank.removeSource('a').length).toBe(3);
      expect(withBlank.removeSource('a').removeSource('b').isEmpty).toBe(true);
    });
  });

  describe('copies (duplicate, add the same pages again)', () => {
    function keys(sequence: PageSequence): string[] {
      return sequence.pages.map((page) => page.key);
    }

    it('puts a copy of each selected page right after it', () => {
      const duplicated = twoFiles.duplicate(PageSelection.of([0, 3]));

      expect(describe_(duplicated)).toBe('a1 a1 a2 a3 b1 b1 b2');
      expect(new Set(keys(duplicated)).size).toBe(7);
    });

    it('keeps the rotation of the page it copies', () => {
      const turned = twoFiles.rotate(PageSelection.of([1]), 1);

      expect(describe_(turned.duplicate(PageSelection.of([1])))).toBe('a1 a2@90 a2@90 a3 b1 b2');
    });

    it('gives a new copy number each time the same page is copied', () => {
      const twice = PageSequence.fromSource('a', 1)
        .duplicate(PageSelection.of([0]))
        .duplicate(PageSelection.of([0]));

      expect(new Set(keys(twice)).size).toBe(3);
    });

    it('renumbers the pages appended a second time, so every key stays unique', () => {
      const again = twoFiles.append(PageSequence.fromSource('a', 3));

      expect(describe_(again)).toBe('a1 a2 a3 b1 b2 a1 a2 a3');
      expect(new Set(keys(again)).size).toBe(8);
    });

    it('inserts one page at a given position', () => {
      expect(describe_(twoFiles.insert(PageRef.of('b', 1), 1))).toBe('a1 b2 a2 a3 b1 b2');
      expect(describe_(twoFiles.insert(PageRef.of('a', 0), 5))).toBe('a1 a2 a3 b1 b2 a1');
      expect(new Set(keys(twoFiles.insert(PageRef.of('b', 1), 0))).size).toBe(6);
    });

    it('refuses to insert outside the sequence', () => {
      expect(() => twoFiles.insert(PageRef.of('a', 0), 6)).toThrow(RangeError);
      expect(() => twoFiles.insert(PageRef.of('a', 0), -1)).toThrow(RangeError);
    });

    it('says which pages of a source it uses', () => {
      const used = twoFiles.remove(PageSelection.of([1])).usedPageIndexes('a');

      expect([...used].sort()).toEqual([0, 2]);
      expect(twoFiles.usedPageIndexes('c').size).toBe(0);
    });
  });

  describe('to the start or the end (D-045)', () => {
    it('moves the selected pages to the start, in their order', () => {
      expect(describe_(twoFiles.moveToStart(PageSelection.of([1, 3])))).toBe('a2 b1 a1 a3 b2');
    });

    it('moves the selected pages to the end, in their order', () => {
      expect(describe_(twoFiles.moveToEnd(PageSelection.of([0, 3])))).toBe('a2 a3 b2 a1 b1');
    });

    it('changes nothing without a selection', () => {
      expect(describe_(twoFiles.moveToStart(PageSelection.empty()))).toBe(describe_(twoFiles));
      expect(describe_(twoFiles.moveToEnd(PageSelection.empty()))).toBe(describe_(twoFiles));
    });
  });

  describe('blank pages (D-045)', () => {
    it('inserts blank pages, each with its own key', () => {
      const sequence = twoFiles.insert(PageRef.blank(), 1).insert(PageRef.blank(), 5);

      expect(sequence.pages.filter((page) => page.isBlank)).toHaveLength(2);
      expect(new Set(sequence.pages.map((page) => page.key)).size).toBe(7);
    });

    it('does not count a blank page as a source document', () => {
      const sequence = PageSequence.empty()
        .insert(PageRef.blank(), 0)
        .append(PageSequence.fromSource('a', 1));

      expect(sequence.sourceIds()).toEqual(['a']);
    });
  });
});
