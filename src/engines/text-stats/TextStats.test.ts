import { describe, expect, it } from 'vitest';

import { TextStats } from './TextStats';

const stats = new TextStats();
const en = (text: string) => stats.analyse(text, 'en');
const fr = (text: string) => stats.analyse(text, 'fr');

describe('counts', () => {
  it('counts nothing in an empty text', () => {
    const result = en('');
    expect(result.counts).toEqual({
      words: 0,
      characters: 0,
      charactersWithoutSpaces: 0,
      sentences: 0,
      paragraphs: 0,
      lines: 0,
    });
  });

  it('counts words, characters with and without spaces', () => {
    const { counts } = en('Hello big world');
    expect(counts.words).toBe(3);
    expect(counts.characters).toBe(15);
    expect(counts.charactersWithoutSpaces).toBe(13);
  });

  it('counts a character as a reader sees it, not as UTF-16 units', () => {
    const { counts } = en('a\u{1f468}‍\u{1f469}‍\u{1f467} é');
    expect(counts.characters).toBe(4);
    expect(counts.charactersWithoutSpaces).toBe(3);
  });

  it('counts a French word with an apostrophe or a hyphen as one', () => {
    expect(fr("L'été d'aujourd'hui, c'est-à-dire").counts.words).toBe(3);
  });

  it('does not count punctuation or emoji as words', () => {
    expect(en('well — (really) ... 😀 !').counts.words).toBe(2);
  });

  it('counts numbers as words', () => {
    expect(en('in 2024 we sold 1,500 items').counts.words).toBe(6);
  });

  it('counts sentences, whatever ends them', () => {
    expect(en('One. Two? Three!  And "four." Five').counts.sentences).toBe(5);
  });

  it('does not cut a sentence at a decimal number or an abbreviation of a title', () => {
    expect(en('It costs 3.50 euros. Fine.').counts.sentences).toBe(2);
  });

  it('counts paragraphs as blocks of text separated by blank lines', () => {
    expect(en('A\nstill A\n\n\nB\n  \nC\n').counts.paragraphs).toBe(3);
  });

  it('counts lines, CRLF included, with a last line even without a break', () => {
    expect(en('a\r\nb\n\nc').counts.lines).toBe(4);
    expect(en('a\n').counts.lines).toBe(1);
  });
});

describe('averages', () => {
  it('gives the average word length in letters and the average sentence length in words', () => {
    const { averages } = en('Cat sat. The dog ran home!');
    expect(averages.wordLength).toBeCloseTo((3 + 3 + 3 + 3 + 3 + 4) / 6);
    expect(averages.sentenceLength).toBe(3);
  });

  it('is zero for an empty text', () => {
    expect(en('').averages).toEqual({ wordLength: 0, sentenceLength: 0 });
  });
});

describe('most frequent words', () => {
  const text = 'The cat and the dog. THE end, and the cat again.';

  it('ranks words by count, case ignored, ties by first appearance', () => {
    expect(en(text).frequent.slice(0, 4)).toEqual([
      { word: 'the', count: 4 },
      { word: 'cat', count: 2 },
      { word: 'and', count: 2 },
      { word: 'dog', count: 1 },
    ]);
  });

  it('can leave out the common words of the language', () => {
    expect(en(text).frequentWithoutStopWords.slice(0, 3)).toEqual([
      { word: 'cat', count: 2 },
      { word: 'dog', count: 1 },
      { word: 'end', count: 1 },
    ]);
  });

  it('knows the French stop words, and sees through elisions', () => {
    const result = fr("L'homme et l'enfant. Le chien de l'homme, c'est un chien.");
    expect(result.frequentWithoutStopWords.slice(0, 3)).toEqual([
      { word: 'homme', count: 2 },
      { word: 'chien', count: 2 },
      { word: 'enfant', count: 1 },
    ]);
  });

  it('keeps only the top of a long list', () => {
    const words = Array.from({ length: 200 }, (_, index) => `word${String(index)}`).join(' ');
    expect(en(words).frequent).toHaveLength(50);
  });
});

describe('repeated phrases', () => {
  it('finds groups of 2 to 4 words that come back, longest first on equal counts', () => {
    const result = en('red apple pie today. I like red apple pie. Red apple pie is good.');
    expect(result.phrases[0]).toEqual({ phrase: 'red apple pie', words: 3, count: 3 });
  });

  it('does not list a part of a phrase that has the same count as the whole', () => {
    const result = en('red apple pie today. I like red apple pie. Red apple pie is good.');
    expect(result.phrases.map((found) => found.phrase)).not.toContain('apple pie');
  });

  it('does not join words across a comma or a full stop', () => {
    expect(en('one, two. one, two; one two three. four').phrases).toEqual([]);
  });

  it('skips phrases that begin or end with a stop word when asked', () => {
    const result = en('the green bike is red. the green bike is blue.');
    expect(result.phrases.map((found) => found.phrase)).toContain('the green bike is');
    expect(result.phrasesWithoutStopWords.map((found) => found.phrase)).toEqual(['green bike']);
  });

  it('shows the phrase as it is written the first time', () => {
    expect(en('Big Red Dog. big red dog.').phrases[0]?.phrase).toBe('Big Red Dog');
  });
});

describe('duplicated consecutive words', () => {
  it('finds a word typed twice in a row, case ignored, with where and some context', () => {
    const result = fr('Je pense que le le chat dort.');
    expect(result.duplicates.total).toBe(1);
    expect(result.duplicates.items).toEqual([
      { word: 'le', times: 2, start: 13, context: 'Je pense que le le chat dort.' },
    ]);
  });

  it('counts a run of three as one finding', () => {
    expect(en('very very very good').duplicates.items[0]).toMatchObject({ word: 'very', times: 3 });
  });

  it('ignores words split by punctuation, and numbers', () => {
    expect(en('No. No way, way out 1 1 and 2 2').duplicates.total).toBe(0);
  });

  it('keeps only the first findings in the list but counts all of them', () => {
    const result = en(Array.from({ length: 300 }, () => 'x x').join(' | '));
    expect(result.duplicates.total).toBe(300);
    expect(result.duplicates.items).toHaveLength(200);
  });
});
