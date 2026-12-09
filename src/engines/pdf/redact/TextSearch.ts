import { union, type Rect } from '../content/Geometry';
import type { TextLine, TextWord } from '../content/TextLayout';
import { foldQuery, foldWithSources } from '../../shared/TextFold';
import { RedactError } from './RedactError';
import { REDACT_LIMITS } from './RedactionPlan';

/** A hit is framed this much wider than its words (spec § 2, point 6), in PDF points. */
export const HIT_MARGIN = 1;
/** Characters of context shown on each side of a hit. */
const CONTEXT = 28;
/** A search stops after this many hits. */
export const MAX_HITS = 1000;

/** The words and lines of a page, as the editor's document reads them. */
export interface SearchablePage {
  readonly words: readonly TextWord[];
  readonly lines: readonly TextLine[];
}

/** One occurrence of the searched text. */
export interface TextHit {
  readonly id: string;
  readonly page: number;
  /** One box per line the occurrence runs over (a word cut by a hyphen spans two). */
  readonly rects: readonly Rect[];
  /** The occurrence and a little of the text around it, for the list (E7: shown as text). */
  readonly before: string;
  readonly match: string;
  readonly after: string;
}

export interface SearchOptions {
  readonly matchCase: boolean;
}

/** The text of a page, with the word each character belongs to (`-1` between words). */
interface PageString {
  readonly text: string;
  readonly owners: readonly number[];
  readonly words: readonly TextWord[];
}

/** A line ends with a hyphen and the next one goes on in lower case: one word, cut in two. */
function cutWord(previous: string, next: string): boolean {
  return /[-\u00ad]$/u.test(previous) && /^\p{Ll}/u.test(next);
}

/**
 * The text of a page as one string: words joined by spaces, lines by a line break, except a
 * word cut at the end of a line, which is joined back without its hyphen (A1).
 */
function pageString(page: SearchablePage): PageString {
  const byId = new Map(page.words.map((word) => [word.id, word]));
  const words: TextWord[] = [];
  const owners: number[] = [];
  let text = '';
  const append = (piece: string, owner: number): void => {
    text += piece;
    for (let unit = 0; unit < piece.length; unit += 1) {
      owners.push(owner);
    }
  };
  page.lines.forEach((line, lineIndex) => {
    const lineWords = line.wordIds.flatMap((id) => byId.get(id) ?? []);
    const next = page.lines[lineIndex + 1]?.text.trimStart() ?? '';
    const last = lineWords.at(-1);
    const joined = last !== undefined && cutWord(last.text, next);
    lineWords.forEach((word, index) => {
      if (index > 0) {
        append(' ', -1);
      }
      append(word === last && joined ? word.text.slice(0, -1) : word.text, words.length);
      words.push(word);
    });
    if (last !== undefined && !joined) {
      append('\n', -1);
    }
  });
  return { text, owners, words };
}

function grow(rect: Rect, by: number): Rect {
  return { x0: rect.x0 - by, y0: rect.y0 - by, x1: rect.x1 + by, y1: rect.y1 + by };
}

/** A piece of context, cut at a word and marked with an ellipsis when it was cut. */
function context(text: string, from: number, to: number, side: 'before' | 'after'): string {
  const raw = text.slice(Math.max(0, from), Math.min(text.length, to)).replace(/\n/g, ' ');
  if (side === 'before') {
    if (from <= 0) {
      return raw.trimStart();
    }
    const space = raw.indexOf(' ');
    return `…${(space >= 0 ? raw.slice(space + 1) : raw).trimStart()}`;
  }
  if (to >= text.length) {
    return raw.trimEnd();
  }
  const space = raw.lastIndexOf(' ');
  return `${(space > 0 ? raw.slice(0, space) : raw).trimEnd()}…`;
}

/**
 * Finds a text in the pages of a document (spec A1): case ignored unless asked, accents and
 * kinds of spaces always ignored, a word cut by a hyphen found whole. Each hit covers the
 * whole words it touches, never less: a box a little too wide hides a comma, a box too
 * narrow would leave a letter.
 * @throws RedactError for a search longer than the field allows.
 */
export function searchPages(
  pages: readonly SearchablePage[],
  query: string,
  options: SearchOptions,
): TextHit[] {
  if (Array.from(query).length > REDACT_LIMITS.queryLength) {
    throw new RedactError('invalid-plan', 'The search is too long');
  }
  const wanted = foldQuery(query, options.matchCase);
  const hits: TextHit[] = [];
  if (wanted === '') {
    return hits;
  }
  pages.forEach((page, pageIndex) => {
    if (hits.length >= MAX_HITS) {
      return;
    }
    const string = pageString(page);
    const folded = foldWithSources(string.text, options.matchCase);
    // Line breaks fold to spaces: a phrase may run from one line to the next.
    const haystack = folded.text;
    for (
      let at = haystack.indexOf(wanted);
      at >= 0 && hits.length < MAX_HITS;
      at = haystack.indexOf(wanted, at + wanted.length)
    ) {
      const start = folded.sources[at] ?? 0;
      const end = (folded.sources[at + wanted.length - 1] ?? start) + 1;
      const owners = new Set<number>();
      for (let index = start; index < end; index += 1) {
        const owner = string.owners[index] ?? -1;
        if (owner >= 0) {
          owners.add(owner);
        }
      }
      const byLine = new Map<string, Rect>();
      for (const owner of owners) {
        const word = string.words[owner];
        if (word !== undefined) {
          const known = byLine.get(word.lineId);
          byLine.set(word.lineId, known === undefined ? word.box : union(known, word.box));
        }
      }
      hits.push({
        id: `${String(pageIndex)}:${String(start)}`,
        page: pageIndex,
        rects: [...byLine.values()].map((rect) => grow(rect, HIT_MARGIN)),
        before: context(string.text, start - CONTEXT, start, 'before'),
        match: string.text.slice(start, end).replace(/\n/g, ' '),
        after: context(string.text, end, end + CONTEXT, 'after'),
      });
    }
  });
  return hits;
}
