import { isStopWord } from './StopWords';
import type { TextLanguage } from './Language';
import type { WordToken } from './WordTokens';

export interface RepeatedPhrase {
  /** As written the first time it appears. */
  readonly phrase: string;
  readonly words: number;
  readonly count: number;
}

export interface DuplicatedWord {
  readonly word: string;
  /** How many times in a row. */
  readonly times: number;
  /** UTF-16 offset of the first one. */
  readonly start: number;
  readonly context: string;
}

export interface DuplicatedWords {
  readonly total: number;
  readonly items: readonly DuplicatedWord[];
}

const SHORTEST = 2;
const LONGEST = 4;
/** How many phrases and duplicates are kept. */
export const PHRASE_LIMIT = 30;
export const DUPLICATE_LIMIT = 200;
const CONTEXT = 20;

/** Where each word is followed by the next with nothing but spaces between them. */
function linksOf(text: string, tokens: readonly WordToken[]): boolean[] {
  return tokens.map((token, index) => {
    const next = tokens[index + 1];
    return next !== undefined && /^\s*$/u.test(text.slice(token.end, next.start));
  });
}

interface Group {
  count: number;
  first: number;
}

/** Groups of 2 to 4 words that come back, found without leaving a sentence or a clause. */
export class PhraseFinder {
  private readonly links: boolean[];
  private readonly groups = new Map<number, Map<string, Group>>();

  constructor(
    private readonly text: string,
    private readonly tokens: readonly WordToken[],
    private readonly language: TextLanguage,
  ) {
    this.links = linksOf(text, tokens);
    for (let size = SHORTEST; size <= LONGEST; size++) this.groups.set(size, this.count(size));
  }

  /** The phrases seen at least twice; a part that is always inside a longer one is left out. */
  find(withoutStopWords: boolean): RepeatedPhrase[] {
    const found: (RepeatedPhrase & { first: number })[] = [];
    for (let size = SHORTEST; size <= LONGEST; size++) {
      const next = this.groups.get(size + 1);
      for (const [key, { count, first }] of this.groups.get(size) ?? []) {
        if (withoutStopWords && this.edgesAreStopWords(key)) continue;
        if (next !== undefined && this.isInsideLonger(key, count, next, withoutStopWords)) continue;
        const last = this.tokens[first + size - 1];
        const head = this.tokens[first];
        if (head === undefined || last === undefined) continue;
        found.push({
          phrase: this.text.slice(head.start, last.end),
          words: size,
          count,
          first,
        });
      }
    }
    found.sort((a, b) => b.count - a.count || b.words - a.words || a.first - b.first);
    return found.slice(0, PHRASE_LIMIT).map(({ phrase, words, count }) => ({
      phrase,
      words,
      count,
    }));
  }

  /** The groups of `size` words seen twice or more. */
  private count(size: number): Map<string, Group> {
    const groups = new Map<string, Group>();
    // A group of `size` words can only repeat if its first `size - 1` words already do.
    const shorter = size > SHORTEST ? this.groups.get(size - 1) : undefined;
    for (let start = 0; start + size <= this.tokens.length; start++) {
      if (!this.isLinked(start, size)) continue;
      if (shorter !== undefined && !shorter.has(this.keyOf(start, size - 1))) continue;
      const key = this.keyOf(start, size);
      const group = groups.get(key);
      if (group === undefined) groups.set(key, { count: 1, first: start });
      else group.count++;
    }
    for (const [key, group] of groups) if (group.count < 2) groups.delete(key);
    return groups;
  }

  private isLinked(start: number, size: number): boolean {
    for (let index = start; index < start + size - 1; index++) {
      if (!this.links[index]) return false;
    }
    return true;
  }

  private keyOf(start: number, size: number): string {
    return this.tokens
      .slice(start, start + size)
      .map((token) => token.key)
      .join(' ');
  }

  private edgesAreStopWords(key: string): boolean {
    const words = key.split(' ');
    const first = words[0] ?? '';
    const last = words[words.length - 1] ?? '';
    return isStopWord(first, this.language) || isStopWord(last, this.language);
  }

  /** Whether a longer phrase, as often as this one, holds it at its start or its end. */
  private isInsideLonger(
    key: string,
    count: number,
    longer: ReadonlyMap<string, Group>,
    withoutStopWords: boolean,
  ): boolean {
    for (const [other, group] of longer) {
      if (group.count !== count) continue;
      if (withoutStopWords && this.edgesAreStopWords(other)) continue;
      if (other.startsWith(`${key} `) || other.endsWith(` ${key}`)) return true;
    }
    return false;
  }
}

/** The words typed twice in a row ("le le"): spaces only between them, numbers left alone. */
export function findDuplicatedWords(text: string, tokens: readonly WordToken[]): DuplicatedWords {
  const items: DuplicatedWord[] = [];
  let total = 0;
  let index = 0;
  while (index < tokens.length) {
    const token = tokens[index];
    if (token === undefined) break;
    let times = 1;
    while (
      isRepeatOf(text, token, tokens[index + times - 1], tokens[index + times]) &&
      !/^[\p{N}\s.,]+$/u.test(token.key)
    ) {
      times++;
    }
    if (times > 1) {
      total++;
      if (items.length < DUPLICATE_LIMIT) {
        const last = tokens[index + times - 1] ?? token;
        items.push({
          word: token.key,
          times,
          start: token.start,
          context: contextOf(text, token.start, last.end),
        });
      }
    }
    index += times;
  }
  return { total, items };
}

function isRepeatOf(
  text: string,
  first: WordToken,
  previous: WordToken | undefined,
  next: WordToken | undefined,
): boolean {
  return (
    previous !== undefined &&
    next !== undefined &&
    next.key === first.key &&
    /^\s+$/u.test(text.slice(previous.end, next.start))
  );
}

function contextOf(text: string, start: number, end: number): string {
  return text
    .slice(Math.max(0, start - CONTEXT), Math.min(text.length, end + CONTEXT))
    .replace(/\s+/gu, ' ')
    .trim();
}
