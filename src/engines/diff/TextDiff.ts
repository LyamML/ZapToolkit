import { inlineParts, type Granularity, type InlinePart } from './InlineDiff';
import { commonRuns } from './Myers';

/** How two texts are compared. */
export interface DiffOptions {
  /** Lines that differ only by spaces, tabs or their indentation are the same (as `diff -w`). */
  readonly ignoreWhitespace: boolean;
  /** Lines that differ only by the case of their letters are the same. */
  readonly ignoreCase: boolean;
  /** What is marked inside a changed line: whole words or single characters. */
  readonly granularity: Granularity;
}

export const DEFAULT_DIFF_OPTIONS: DiffOptions = {
  ignoreWhitespace: false,
  ignoreCase: false,
  granularity: 'word',
};

/** A line of one of the texts. */
export interface DiffLine {
  /** From 1, in its own text. */
  readonly number: number;
  readonly text: string;
  /**
   * For a changed line like its pair on the other side: its parts, the changed ones
   * marked. None for a line removed or added, or too unlike its pair: it changed whole.
   */
  readonly parts?: readonly InlinePart[];
}

/**
 * A stretch of both texts. `same`: lines found on both sides, line for line (they may
 * differ in spaces or case when those are ignored). `change`: the old lines are replaced by
 * the new ones; either side may be empty. The first old line goes with the first new
 * one, and so on: such pairs are the changed lines, the rest are removed or added.
 */
export interface DiffBlock {
  readonly kind: 'same' | 'change';
  readonly old: readonly DiffLine[];
  readonly new: readonly DiffLine[];
}

export interface DiffStats {
  readonly added: number;
  readonly removed: number;
  readonly changed: number;
  readonly unchanged: number;
}

export interface TextDiff {
  readonly blocks: readonly DiffBlock[];
  readonly stats: DiffStats;
  /** Nothing to change: no block of kind `change`. */
  readonly identical: boolean;
  /** Whether each text ends with a line end. */
  readonly finalNewline: { readonly old: boolean; readonly new: boolean };
}

interface SplitText {
  readonly lines: string[];
  readonly finalNewline: boolean;
}

/** The lines of a text, whatever its line ends: `\n`, `\r\n` or `\r`. */
export function splitLines(text: string): SplitText {
  if (text === '') return { lines: [], finalNewline: false };
  const lines = text.split(/\r\n|\r|\n/);
  const finalNewline = lines.at(-1) === '';
  if (finalNewline) lines.pop();
  return { lines, finalNewline };
}

/** Compares two texts line by line, with the least number of lines added and removed. */
export class TextDiffer {
  constructor(private readonly options: DiffOptions = DEFAULT_DIFF_OPTIONS) {}

  diff(oldText: string, newText: string): TextDiff {
    const before = splitLines(oldText);
    const after = splitLines(newText);
    const ids = new Map<string, number>();
    // A last line without its line end differs from the same line with one, as in `diff`,
    // unless spaces are ignored.
    const markEnd = before.finalNewline !== after.finalNewline && !this.options.ignoreWhitespace;
    const oldIds = this.#idsOf(before, ids, markEnd);
    const newIds = this.#idsOf(after, ids, markEnd);
    const runs = commonRuns(oldIds, newIds);

    const blocks: DiffBlock[] = [];
    const stats = { added: 0, removed: 0, changed: 0, unchanged: 0 };
    let i = 0;
    let j = 0;
    const lines = (from: string[], start: number, end: number): DiffLine[] =>
      from.slice(start, end).map((text, k) => ({ number: start + k + 1, text }));
    const change = (oldEnd: number, newEnd: number): void => {
      if (oldEnd === i && newEnd === j) return;
      const removed = oldEnd - i;
      const added = newEnd - j;
      const pairs = Math.min(removed, added);
      stats.changed += pairs;
      stats.removed += removed - pairs;
      stats.added += added - pairs;
      const oldLines: DiffLine[] = lines(before.lines, i, oldEnd);
      const newLines: DiffLine[] = lines(after.lines, j, newEnd);
      for (let k = 0; k < pairs; k++) {
        const [oldLine, newLine] = [oldLines[k], newLines[k]];
        if (oldLine === undefined || newLine === undefined) continue;
        const parts = inlineParts(oldLine.text, newLine.text, this.options);
        if (parts !== undefined) {
          oldLines[k] = { ...oldLine, parts: parts[0] };
          newLines[k] = { ...newLine, parts: parts[1] };
        }
      }
      blocks.push({ kind: 'change', old: oldLines, new: newLines });
    };
    for (const run of runs) {
      change(run.oldStart, run.newStart);
      i = run.oldStart + run.length;
      j = run.newStart + run.length;
      stats.unchanged += run.length;
      blocks.push({
        kind: 'same',
        old: lines(before.lines, run.oldStart, i),
        new: lines(after.lines, run.newStart, j),
      });
    }
    change(before.lines.length, after.lines.length);

    return {
      blocks,
      stats,
      identical: blocks.every((block) => block.kind === 'same'),
      finalNewline: { old: before.finalNewline, new: after.finalNewline },
    };
  }

  #idsOf(text: SplitText, ids: Map<string, number>, markEnd: boolean): Int32Array {
    const out = new Int32Array(text.lines.length);
    text.lines.forEach((line, index) => {
      let key = this.#key(line);
      if (markEnd && !text.finalNewline && index === text.lines.length - 1) key += '\n';
      let id = ids.get(key);
      if (id === undefined) {
        id = ids.size;
        ids.set(key, id);
      }
      out[index] = id;
    });
    return out;
  }

  /** What is compared of a line. */
  #key(line: string): string {
    let key = this.options.ignoreWhitespace ? line.replace(/\s+/g, '') : line;
    if (this.options.ignoreCase) key = key.toLowerCase();
    return key;
  }
}
