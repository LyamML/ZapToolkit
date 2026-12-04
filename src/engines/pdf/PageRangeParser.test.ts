import { InvalidRangeError, PageRangeParser } from './PageRangeParser';

const parser = new PageRangeParser();

function positions(input: string, pageCount = 12): number[] {
  return [...parser.parse(input, pageCount).positions];
}

function failure(input: string, pageCount = 12): InvalidRangeError {
  try {
    parser.parse(input, pageCount);
  } catch (error) {
    if (error instanceof InvalidRangeError) {
      return error;
    }
    throw error;
  }
  throw new Error(`"${input}" was accepted`);
}

describe('PageRangeParser', () => {
  describe('parse', () => {
    it('reads single pages and spans, as page numbers', () => {
      expect(positions('1-3, 7')).toEqual([0, 1, 2, 6]);
    });

    it('reads an open end as "up to the last page"', () => {
      expect(positions('10-')).toEqual([9, 10, 11]);
    });

    it('reads an open start as "from the first page"', () => {
      expect(positions('-2')).toEqual([0, 1]);
    });

    it('is tolerant: spaces, semicolons, en dashes, duplicates, any order', () => {
      expect(positions(' 7 ;1 – 2,, 2 ')).toEqual([0, 1, 6]);
    });

    it('rejects an empty input', () => {
      expect(failure('  ').reason).toBe('empty');
    });

    it('rejects text that is not a page number', () => {
      const error = failure('1, abc');

      expect(error.reason).toBe('syntax');
      expect(error.token).toBe('abc');
      expect(error.code).toBe('invalid-range');
    });

    it('rejects page zero', () => {
      expect(failure('0-3').reason).toBe('zero');
    });

    it('rejects a reversed span', () => {
      const error = failure('5-2');

      expect(error.reason).toBe('reversed');
      expect(error.token).toBe('5-2');
    });

    it('rejects a page beyond the end and says how many pages there are', () => {
      const error = failure('40');

      expect(error.reason).toBe('out-of-bounds');
      expect(error.pageCount).toBe(12);
    });
  });

  describe('parseGroups (split by ranges)', () => {
    it('keeps each part as its own group, in the typed order', () => {
      const groups = parser.parseGroups('4-5, 1-2, 9', 12).map((group) => group.positions);

      expect(groups).toEqual([[3, 4], [0, 1], [8]]);
    });

    it('applies the same checks as parse', () => {
      expect(() => parser.parseGroups('1, 99', 12)).toThrow(InvalidRangeError);
    });
  });
});
