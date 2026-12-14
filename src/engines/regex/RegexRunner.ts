import { compileRegex, type RegexProblem } from './RegexCompiler';
import { captureGroupsOf } from './RegexGroups';

/** The most matches listed: past them, the list stops and says so. */
export const MATCH_LIMIT = 10_000;

export interface RunRequest {
  readonly source: string;
  readonly flags: string;
  readonly text: string;
  /** What replaces each match, with `$1`, `$<name>`, `$&`… as `String.replace` reads them. */
  readonly replacement: string;
  /** The most matches listed; {@link MATCH_LIMIT} by default. */
  readonly limit?: number;
}

/** A group of a match; a group the match did not go through has no text and no place. */
export interface GroupMatch {
  readonly number: number;
  readonly name: string | undefined;
  readonly text: string | undefined;
  readonly index: number | undefined;
  readonly end: number | undefined;
}

/** A match, where it starts and ends in UTF-16 code units, as JavaScript counts. */
export interface RegexMatch {
  readonly index: number;
  readonly end: number;
  readonly text: string;
  readonly groups: readonly GroupMatch[];
}

export interface RegexRun {
  readonly matches: readonly RegexMatch[];
  /** More matches than the limit: only the first ones are listed. */
  readonly truncated: boolean;
  /** The text with the matches replaced, as `text.replace(regex, replacement)` gives it. */
  readonly replaced: string;
  /** The text cut at each match, as `text.split(regex)` gives it. */
  readonly parts: readonly string[];
}

export type RunResult =
  | { readonly ok: true; readonly run: RegexRun }
  | { readonly ok: false; readonly problem: RegexProblem };

/** The place after an empty match: a whole character further when the pattern reads code points. */
function stepOver(text: string, index: number, unicode: boolean): number {
  if (unicode && index < text.length - 1) {
    const unit = text.charCodeAt(index);
    const next = text.charCodeAt(index + 1);
    if (unit >= 0xd800 && unit <= 0xdbff && next >= 0xdc00 && next <= 0xdfff) return index + 2;
  }
  return index + 1;
}

/**
 * Runs a pattern on a text the way JavaScript does: the matches (all of them with g, the
 * first one without, one after the other from the start with y), the text replaced and the
 * text split. A pattern that backtracks without end blocks this call: run it in a worker.
 */
export function runRegex(request: RunRequest): RunResult {
  const { source, flags, text, replacement, limit = MATCH_LIMIT } = request;
  const compiled = compileRegex(source, flags);
  if (!compiled.ok) return compiled;
  // d gives the place of every group; it changes nothing else of the matching.
  const finder = new RegExp(source, flags.includes('d') ? flags : `${flags}d`);
  const global = flags.includes('g');
  const unicode = flags.includes('u') || flags.includes('v');
  const groups = captureGroupsOf(source, flags);
  const matches: RegexMatch[] = [];
  let truncated = false;
  for (let found = finder.exec(text); found !== null; found = finder.exec(text)) {
    if (matches.length === limit) {
      truncated = true;
      break;
    }
    const indices = found.indices;
    matches.push({
      index: found.index,
      end: found.index + found[0].length,
      text: found[0],
      groups: groups.map(({ number, name }) => {
        const place = indices?.[number];
        return {
          number,
          name,
          text: found[number],
          index: place?.[0],
          end: place?.[1],
        };
      }),
    });
    if (!global) break;
    if (found[0] === '') finder.lastIndex = stepOver(text, finder.lastIndex, unicode);
  }
  return {
    ok: true,
    run: {
      matches,
      truncated,
      replaced: text.replace(compiled.regex, replacement),
      parts: text.split(compiled.regex),
    },
  };
}
