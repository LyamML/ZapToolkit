import { commonRuns } from './Myers';

/** A piece of a changed line: marked when it is not on the other side. */
export interface InlinePart {
  readonly text: string;
  readonly changed: boolean;
}

/** What is compared inside a pair of lines: whole words, or single characters. */
export type Granularity = 'word' | 'char';

export interface InlineOptions {
  readonly granularity: Granularity;
  readonly ignoreWhitespace: boolean;
  readonly ignoreCase: boolean;
}

/** Past this many characters in a pair, a line is shown changed as a whole: no cost. */
export const MAX_INLINE_CHARS = 20_000;

/** Below this share of characters in common, the lines are unrelated: no marks either. */
const MIN_LIKENESS = 0.4;

/** Words (letters, digits, `_`), runs of spaces, and any other character on its own. */
const WORD_TOKENS = /[\p{L}\p{N}\p{M}_]+|\s+|[^]/gu;
/** A token of spaces: tokens are all spaces or have none, so its first character tells. */
const SPACE = /^\s/u;

function tokensOf(line: string, granularity: Granularity): string[] {
  return granularity === 'word' ? (line.match(WORD_TOKENS) ?? []) : Array.from(line);
}

interface Side {
  readonly tokens: string[];
  /** Whether each token is spaces only (a token is all spaces or has none). */
  readonly blank: boolean[];
  /** Index of each compared token in `tokens`. */
  readonly compared: number[];
  readonly changed: boolean[];
}

/**
 * The parts of two lines that go together, with what changed from one to the other; none
 * when the lines are too long or too unlike to be worth marking.
 */
export function inlineParts(
  oldLine: string,
  newLine: string,
  options: InlineOptions,
): [InlinePart[], InlinePart[]] | undefined {
  if (oldLine.length + newLine.length > MAX_INLINE_CHARS) return undefined;
  const ids = new Map<string, number>();
  const before = side(oldLine, options);
  const after = side(newLine, options);
  const runs = commonRuns(
    before.compared.map((index) => idOf(before.tokens[index] ?? '', options, ids)),
    after.compared.map((index) => idOf(after.tokens[index] ?? '', options, ids)),
  );
  for (const target of [before, after]) {
    for (const index of target.compared) target.changed[index] = true;
  }
  for (const run of runs) {
    for (let k = 0; k < run.length; k++) {
      before.changed[before.compared[run.oldStart + k] ?? 0] = false;
      after.changed[after.compared[run.newStart + k] ?? 0] = false;
    }
  }
  for (const target of [before, after]) bridgeSpaces(target);
  const kept = visibleLength(before, false) + visibleLength(after, false);
  const total = kept + visibleLength(before, true) + visibleLength(after, true);
  if (total > 0 && kept / total < MIN_LIKENESS) return undefined;
  return [partsOf(before), partsOf(after)];
}

/** The tokens of a line; spaces are not compared when they are ignored. */
function side(line: string, options: InlineOptions): Side {
  const tokens = tokensOf(line, options.granularity);
  const blank = tokens.map((token) => SPACE.test(token));
  const compared: number[] = [];
  blank.forEach((isBlank, index) => {
    if (!(options.ignoreWhitespace && isBlank)) compared.push(index);
  });
  return { tokens, blank, compared, changed: new Array<boolean>(tokens.length).fill(false) };
}

function idOf(token: string, options: InlineOptions, ids: Map<string, number>): number {
  const key = options.ignoreCase ? token.toLowerCase() : token;
  let id = ids.get(key);
  if (id === undefined) {
    id = ids.size;
    ids.set(key, id);
  }
  return id;
}

/** Spaces between two changed tokens join them: `[brown fox]`, not `[brown] [fox]`. */
function bridgeSpaces(target: Side): void {
  const { blank, changed } = target;
  for (let index = 1; index < blank.length - 1; index++) {
    if (blank[index] === true && changed[index - 1] === true) {
      let next = index + 1;
      while (blank[next] === true) next++;
      if (changed[next] === true) changed[index] = true;
    }
  }
}

/** Characters other than spaces, in the tokens changed or kept. */
function visibleLength(target: Side, changed: boolean): number {
  let length = 0;
  target.tokens.forEach((token, index) => {
    if (target.blank[index] !== true && target.changed[index] === changed) length += token.length;
  });
  return length;
}

function partsOf(target: Side): InlinePart[] {
  const parts: { text: string; changed: boolean }[] = [];
  target.tokens.forEach((text, index) => {
    const changed = target.changed[index] === true;
    const last = parts.at(-1);
    if (last?.changed === changed) last.text += text;
    else parts.push({ text, changed });
  });
  return parts;
}
