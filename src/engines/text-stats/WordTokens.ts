import type { TextLanguage } from './Language';

/** A word of the text: where it stands, and the form under which it is counted. */
export interface WordToken {
  readonly start: number;
  readonly end: number;
  readonly text: string;
  /** Lower case, with a French elision ("l'", "d'"…) taken off: "L'Été" counts as "été". */
  readonly key: string;
}

const ELISION = /^(?:[ldjmtsnc]|qu|jusqu|lorsqu|puisqu)['’](?=\p{L})/iu;
const HYPHENS = new Set(['-', '‑']);

/**
 * The words of a text by the Unicode rules (`Intl.Segmenter`), in order. Words joined by a
 * hyphen with no space ("rendez-vous", "c'est-à-dire") are one, as a word processor counts them.
 */
export function tokenise(text: string, language: TextLanguage): WordToken[] {
  const segmenter = new Intl.Segmenter(language, { granularity: 'word' });
  const tokens: WordToken[] = [];
  // The word being built, and whether a hyphen just followed it.
  let start = -1;
  let end = -1;
  let hyphenated = false;

  const flush = (): void => {
    if (start < 0) return;
    const word = text.slice(start, end);
    const lower = word.toLowerCase().replaceAll('’', "'");
    tokens.push({
      start,
      end,
      text: word,
      key: language === 'fr' ? lower.replace(ELISION, '') : lower,
    });
    start = -1;
  };

  for (const { segment, index, isWordLike } of segmenter.segment(text)) {
    if (isWordLike === true) {
      if (!hyphenated) {
        flush();
        start = index;
      }
      end = index + segment.length;
      hyphenated = false;
    } else {
      hyphenated = start >= 0 && end === index && HYPHENS.has(segment);
      if (!hyphenated) flush();
    }
  }
  flush();
  return tokens;
}
