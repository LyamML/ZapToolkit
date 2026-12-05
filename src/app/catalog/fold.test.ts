import { fold, queryWords } from './fold';

describe('fold', () => {
  it('lowers the case, drops the accents and reads dashes as spaces', () => {
    expect(fold('  Éditeur   jpg-to_PNG ')).toBe('editeur jpg to png');
  });
});

describe('queryWords', () => {
  it('splits a query into folded words, ignoring blanks', () => {
    expect(queryWords('  Base   64-décode ')).toEqual(['base', '64', 'decode']);
    expect(queryWords('   ')).toEqual([]);
  });
});
