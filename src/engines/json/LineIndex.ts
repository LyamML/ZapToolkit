/** A position in a text, both from 1, as an editor shows it. */
export interface LineColumn {
  readonly line: number;
  readonly column: number;
}

/**
 * Turns offsets into lines and columns, and back. Line starts are found once; each look-up
 * is then a binary search, fast on a 10 MB text.
 */
export class LineIndex {
  private readonly starts: number[] = [0];

  constructor(private readonly text: string) {
    for (let index = text.indexOf('\n'); index !== -1; index = text.indexOf('\n', index + 1)) {
      this.starts.push(index + 1);
    }
  }

  get lineCount(): number {
    return this.starts.length;
  }

  /** Line and column of an offset (clamped to the text). */
  at(offset: number): LineColumn {
    const clamped = Math.max(0, Math.min(offset, this.text.length));
    let low = 0;
    let high = this.starts.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if ((this.starts[middle] ?? 0) <= clamped) {
        low = middle;
      } else {
        high = middle - 1;
      }
    }
    return { line: low + 1, column: clamped - (this.starts[low] ?? 0) + 1 };
  }

  /** Offset of the first character of a line (from 1, clamped). */
  startOf(line: number): number {
    const index = Math.max(1, Math.min(line, this.starts.length)) - 1;
    return this.starts[index] ?? 0;
  }
}

/** Number of lines of a text, counted without building an index (cheap enough for each key). */
export function countLines(text: string): number {
  let count = 1;
  for (let index = text.indexOf('\n'); index !== -1; index = text.indexOf('\n', index + 1)) {
    count += 1;
  }
  return count;
}
