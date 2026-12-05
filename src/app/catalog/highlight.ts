import { foldCharacter, queryWords } from './fold';

const GRAPHEMES = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** A piece of a text, marked when it matches a word of the query. */
export interface Segment {
  readonly text: string;
  readonly marked: boolean;
}

/**
 * Cuts a text into the pieces that match the words of a query and those that do not, so
 * the matches can be shown in a `<mark>`. Case, accents and dashes do not matter, as in
 * the search; the pieces keep the original letters.
 */
export function highlight(text: string, query: string): Segment[] {
  const words = queryWords(query);
  // The folded text, and for each of its characters the original character it came from.
  let folded = '';
  const origin: number[] = [];
  // By grapheme, so a letter and its combining accent stay in the same piece.
  const characters = Array.from(GRAPHEMES.segment(text), ({ segment }) => segment);
  characters.forEach((character, index) => {
    const piece = foldCharacter(character);
    folded += piece;
    for (let i = 0; i < piece.length; i += 1) {
      origin.push(index);
    }
  });

  const marked = new Array<boolean>(characters.length).fill(false);
  for (const word of words) {
    for (let at = folded.indexOf(word); at !== -1; at = folded.indexOf(word, at + 1)) {
      for (let i = at; i < at + word.length; i += 1) {
        marked[origin[i] ?? 0] = true;
      }
    }
  }

  const segments: Segment[] = [];
  characters.forEach((character, index) => {
    const isMarked = marked[index] ?? false;
    const last = segments.at(-1);
    if (last?.marked === isMarked) {
      segments[segments.length - 1] = { text: last.text + character, marked: isMarked };
    } else {
      segments.push({ text: character, marked: isMarked });
    }
  });
  return segments.length === 0 ? [{ text, marked: false }] : segments;
}
