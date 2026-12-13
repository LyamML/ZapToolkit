/** Spaces a text may hold between two words: plain, no-break, thin, ideographic… */
const SPACES = /^[\s\u00a0\u2007\u202f\u2009\u200a\u3000]$/u;

/** Joined letters that compatibility decomposition keeps whole. */
const SPELLED: Readonly<Record<string, string>> = {
  œ: 'oe',
  Œ: 'OE',
  æ: 'ae',
  Æ: 'AE',
  ß: 'ss',
};

/** A text folded for a search, and where each folded character comes from. */
export interface FoldedText {
  readonly text: string;
  /** For each code unit of `text`, the index of the code unit of the source it comes from. */
  readonly sources: readonly number[];
}

/**
 * One character folded: without accents, ligatures spelled out ("\ufb01" → "fi", "œ" → "oe"),
 * every kind of space read as a plain one, and in lower case unless the case must match.
 * May give zero characters (a lone accent) or several.
 */
export function foldCharacter(character: string, matchCase = false): string {
  if (SPACES.test(character)) {
    return ' ';
  }
  const bare = (SPELLED[character] ?? character).normalize('NFKD').replace(/\p{Mn}/gu, '');
  return matchCase ? bare : bare.toLocaleLowerCase();
}

/**
 * Folds a text character by character, keeping the way back to the source: "Hélène" and
 * "helene" fold the same, and a match in the folded text maps back to the original letters.
 */
export function foldWithSources(text: string, matchCase = false): FoldedText {
  let folded = '';
  const sources: number[] = [];
  let index = 0;
  for (const character of text) {
    const piece = foldCharacter(character, matchCase);
    folded += piece;
    for (let unit = 0; unit < piece.length; unit += 1) {
      sources.push(index);
    }
    index += character.length;
  }
  return { text: folded, sources };
}

const SPACES_ALL = /[\s\u00a0\u2007\u202f\u2009\u200a\u3000]/gu;
const SPELLED_ALL = /[œŒæÆß]/gu;
const MARKS = /\p{Mn}/gu;

/**
 * The same fold as `foldWithSources`, in one pass over the whole text and without the way
 * back: for a search that only asks whether a text holds the query.
 */
export function foldText(text: string, matchCase = false): string {
  const bare = text
    .replace(SPACES_ALL, ' ')
    .replace(SPELLED_ALL, (character) => SPELLED[character] ?? character)
    .normalize('NFKD')
    .replace(MARKS, '');
  return matchCase ? bare : bare.toLocaleLowerCase();
}

/** A query folded, its spaces collapsed and trimmed: what a search looks for. */
export function foldQuery(query: string, matchCase = false): string {
  return foldWithSources(query, matchCase).text.replace(/ +/g, ' ').trim();
}

/** The same text without any space, folded: for counts that ignore how a PDF spaces words. */
export function compactFold(text: string, matchCase = false): string {
  return foldWithSources(text, matchCase).text.replace(/\s+/g, '');
}
