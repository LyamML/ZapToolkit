import type { UniformPicker } from '../random/UniformPicker';

/** What a step does to the lines of a text: the lines left, and how many things it changed. */
export interface LineStep {
  readonly lines: string[];
  readonly count: number;
}

const BLANK = /^[ \t\f\v\xa0]*$/;

export function isBlank(line: string): boolean {
  return BLANK.test(line);
}

/** Applies `change` to each line; counts the lines it changed. */
function eachLine(lines: readonly string[], change: (line: string) => string): LineStep {
  let count = 0;
  const out = lines.map((line) => {
    const changed = change(line);
    if (changed !== line) count++;
    return changed;
  });
  return { lines: out, count };
}

export function trimStarts(lines: readonly string[]): LineStep {
  return eachLine(lines, (line) => line.replace(/^[ \t\f\v]+/, ''));
}

export function trimEnds(lines: readonly string[]): LineStep {
  return eachLine(lines, (line) => line.replace(/[ \t\f\v]+$/, ''));
}

/** A run of spaces or tabs after the first character that is not one becomes a single space. */
export function collapseSpaces(lines: readonly string[]): LineStep {
  let count = 0;
  const out = lines.map((line) => {
    const indent = /^[ \t]*/.exec(line)?.[0].length ?? 0;
    let runs = 0;
    const rest = line.slice(indent).replace(/[ \t]{2,}|\t/g, () => {
      runs++;
      return ' ';
    });
    count += runs;
    return line.slice(0, indent) + rest;
  });
  return { lines: out, count };
}

const NUMBER_PREFIX = /^[ \t]*\[?\d+[\]:.)]?(?:[ \t]+|$)/;
const BULLET_PREFIX = /^([ \t]*)[•◦▪▫‣⁃∙·●○■□▶►–—*-][ \t]+/;
/** A line that starts a list item: a bullet, or a number with its mark. */
const LIST_ITEM = /^[ \t]*(?:[•◦▪▫‣⁃∙·●○■□▶►–—*-]|\d+[.)])[ \t]+/;
/** Share of the lines with a number from which the numbers are taken for line numbers. */
const NUMBERED_SHARE = 0.8;

/**
 * Line numbers out. They are numbers only when most of the lines have one (a line of prose may
 * start with a year): below that share, nothing is touched.
 */
export function removeLineNumbers(lines: readonly string[]): LineStep {
  const filled = lines.filter((line) => !isBlank(line));
  const numbered = filled.filter((line) => NUMBER_PREFIX.test(line)).length;
  if (numbered < 2 || numbered < filled.length * NUMBERED_SHARE) {
    return { lines: [...lines], count: 0 };
  }
  return eachLine(lines, (line) => line.replace(NUMBER_PREFIX, ''));
}

export function removeBullets(lines: readonly string[]): LineStep {
  return eachLine(lines, (line) => line.replace(BULLET_PREFIX, '$1'));
}

/** A word cut by a hyphen at the end of a line, the rest of it in lower case on the next. */
export function rejoinHyphenated(lines: readonly string[]): LineStep {
  const out: string[] = [];
  let count = 0;
  for (const line of lines) {
    const previous = out.at(-1);
    if (previous !== undefined && /\p{L}-$/u.test(previous) && /^\p{Ll}/u.test(line)) {
      out[out.length - 1] = previous.slice(0, -1) + line;
      count++;
    } else {
      out.push(line);
    }
  }
  return { lines: out, count };
}

/**
 * `paragraphs`: the lines of a paragraph (what a blank line separates) become one, joined by a
 * space; a line that starts a list item stays on its own. `all`: one line for the whole text.
 */
export function joinLines(lines: readonly string[], mode: 'paragraphs' | 'all'): LineStep {
  if (mode === 'all') {
    const words = lines.filter((line) => !isBlank(line)).map((line) => line.trim());
    return {
      lines: lines.length === 0 ? [] : [words.join(' ')],
      count: Math.max(lines.length - 1, 0),
    };
  }
  const out: string[] = [];
  let count = 0;
  // The lines of the paragraph being read, joined once it ends (joining one by one is quadratic).
  let paragraph: string[] = [];
  const flush = (): void => {
    if (paragraph.length > 0) out.push(paragraph.join(' '));
    paragraph = [];
  };
  for (const line of lines) {
    if (isBlank(line)) {
      flush();
      out.push(line);
    } else if (paragraph.length > 0 && !LIST_ITEM.test(line)) {
      if (paragraph.length === 1) paragraph[0] = (paragraph[0] ?? '').trimEnd();
      paragraph.push(line.trim());
      count++;
    } else {
      flush();
      paragraph.push(line);
    }
  }
  flush();
  return { lines: out, count };
}

/** Out: every blank line, or (`single`) all but the first of a row of them. */
export function blankLines(lines: readonly string[], mode: 'remove' | 'single'): LineStep {
  const out: string[] = [];
  let count = 0;
  let previousBlank = false;
  for (const line of lines) {
    const blank = isBlank(line);
    if (blank && (mode === 'remove' || previousBlank)) count++;
    else out.push(line);
    previousBlank = blank;
  }
  return { lines: out, count };
}

/** The first of the equal lines stays; blank lines are never taken for duplicates. */
export function removeDuplicates(lines: readonly string[], ignoreCase: boolean): LineStep {
  const seen = new Set<string>();
  const out: string[] = [];
  let count = 0;
  for (const line of lines) {
    const key = ignoreCase ? line.toLowerCase() : line;
    if (isBlank(line) || !seen.has(key)) {
      seen.add(key);
      out.push(line);
    } else {
      count++;
    }
  }
  return { lines: out, count };
}

/** The lines in another order; the count is the number of lines that changed place. */
export function reorder(
  lines: readonly string[],
  order: 'sort' | 'sort-descending' | 'reverse' | 'shuffle',
  locale: string,
  picker: UniformPicker,
): LineStep {
  let out: string[];
  if (order === 'reverse') {
    out = [...lines].reverse();
  } else if (order === 'shuffle') {
    out = [...lines];
    for (let i = out.length - 1; i > 0; i--) {
      const j = picker.below(i + 1);
      [out[i], out[j]] = [out[j] as string, out[i] as string];
    }
  } else {
    const collator = new Intl.Collator(locale, { numeric: true });
    out = [...lines].sort((a, b) => collator.compare(a, b));
    if (order === 'sort-descending') out.reverse();
  }
  return { lines: out, count: out.filter((line, index) => line !== lines[index]).length };
}

/** `1. first`, the numbers padded to the width of the last one. A blank line gets its number. */
export function addLineNumbers(lines: readonly string[]): LineStep {
  const width = String(lines.length).length;
  return {
    lines: lines.map((line, index) => {
      const number = `${String(index + 1).padStart(width)}.`;
      return line === '' ? number : `${number} ${line}`;
    }),
    count: lines.length,
  };
}
