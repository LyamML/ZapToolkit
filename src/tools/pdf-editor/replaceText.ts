import { union, type Point, type Rect } from '../../engines/pdf/content/Geometry';
import type { TextLine } from '../../engines/pdf/content/TextLayout';
import type { Edit, ReplaceEdit } from '../../engines/pdf/edit/EditPlan';
import { lineAlignment, type LineAnchor } from '../../engines/pdf/edit/LineAlignment';
import type { EditorWord } from '../../engines/pdf/edit/PdfEditorDocument';

/**
 * "Replace text" works on a run of a line (D-062 § 1): a click opens the whole line, so the
 * new text is written once from its start and never lands on the next word. A line here is
 * what a reader sees as one: the words of one baseline that follow each other in the same
 * font. A change of font (a bold amount after its label) or a wide gap (the columns of a
 * table, often drawn in one text block) starts another run, which keeps its own look.
 */

/** A gap wider than this share of the text size is a column, not a space between words. */
const RUN_GAP = 1.2;
/** Below this, a text counts as horizontal: alignment is only guessed for such lines. */
const FLAT = 0.001;

/** Position of a point along a baseline direction. */
function along(point: Point, angle: number): number {
  return point.x * Math.cos(angle) + point.y * Math.sin(angle);
}

/** Where a word ends along its baseline (the far side of its box). */
function endAlong(word: EditorWord, angle: number): number {
  const { x0, y0, x1, y1 } = word.box;
  return Math.max(
    along({ x: x0, y: y0 }, angle),
    along({ x: x1, y: y0 }, angle),
    along({ x: x0, y: y1 }, angle),
    along({ x: x1, y: y1 }, angle),
  );
}

function startAlong(word: EditorWord, angle: number): number {
  const { x0, y0, x1, y1 } = word.box;
  return Math.min(
    along({ x: x0, y: y0 }, angle),
    along({ x: x1, y: y0 }, angle),
    along({ x: x0, y: y1 }, angle),
    along({ x: x1, y: y1 }, angle),
  );
}

/** Whether `next` continues the run of `previous` (same look, a word space apart). */
function continues(previous: EditorWord, next: EditorWord): boolean {
  const gap = along(next.origin, previous.angle) - endAlong(previous, previous.angle);
  return (
    previous.replaceable &&
    next.replaceable &&
    previous.fontKey === next.fontKey &&
    Math.abs(previous.size - next.size) <= previous.size * 0.05 &&
    gap <= previous.size * RUN_GAP
  );
}

/**
 * The run of words to replace around the words picked (a click, or a search result), in
 * reading order. Words in `taken` (already replaced on their own) stop the run.
 */
export function replaceRun(
  words: readonly EditorWord[],
  picked: readonly EditorWord[],
  taken: ReadonlySet<string> = new Set(),
): EditorWord[] {
  const first = picked[0];
  if (first === undefined) {
    return [];
  }
  const line = words
    .filter((word) => word.lineId === first.lineId)
    .sort((a, b) => along(a.origin, first.angle) - along(b.origin, first.angle));
  const places = picked
    .map((word) => line.findIndex((candidate) => candidate.id === word.id))
    .filter((index) => index >= 0);
  let low = Math.min(...places);
  let high = Math.max(...places);
  const free = (index: number): EditorWord | undefined => {
    const word = line[index];
    return word === undefined || taken.has(word.id) ? undefined : word;
  };
  for (let word = free(low - 1); word !== undefined; word = free(low - 1)) {
    if (!continues(word, line[low] as EditorWord)) {
      break;
    }
    low -= 1;
  }
  for (let word = free(high + 1); word !== undefined; word = free(high + 1)) {
    if (!continues(line[high] as EditorWord, word)) {
      break;
    }
    high += 1;
  }
  return line.slice(low, high + 1);
}

/**
 * The text of a run as the field shows it, and the characters of the words picked, selected
 * when the field opens: typing then replaces only them. No word picked selects everything.
 */
export function runText(
  run: readonly EditorWord[],
  picked: readonly EditorWord[],
): { readonly text: string; readonly selection: { readonly start: number; readonly end: number } } {
  const ids = new Set(picked.map((word) => word.id));
  let text = '';
  let start = -1;
  let end = -1;
  run.forEach((word, index) => {
    if (index > 0) {
      text += ' ';
    }
    if (ids.has(word.id)) {
      start = start < 0 ? text.length : start;
      end = text.length + word.text.length;
    }
    text += word.text;
  });
  return { text, selection: start < 0 ? { start: 0, end: text.length } : { start, end } };
}

/** Where a run starts on its baseline, how long it is along it, and the box around it. */
export function runExtent(run: readonly EditorWord[]): {
  readonly origin: Point;
  readonly angle: number;
  readonly width: number;
  readonly box: Rect;
} {
  const first = run[0];
  if (first === undefined) {
    return { origin: { x: 0, y: 0 }, angle: 0, width: 0, box: { x0: 0, y0: 0, x1: 0, y1: 0 } };
  }
  const angle = first.angle;
  const end = Math.max(...run.map((word) => endAlong(word, angle)));
  return {
    origin: first.origin,
    angle,
    width: end - along(first.origin, angle),
    box: run.map((word) => word.box).reduce(union),
  };
}

/**
 * What keeps a run in place once replaced (D-062 § 3): its centre or its right edge, guessed
 * from the other lines of the page. A turned text keeps its start, as before: margins and
 * centres are not read along a slanted baseline.
 */
export function runAnchor(
  run: readonly EditorWord[],
  lines: readonly TextLine[],
  pageBox: Rect,
): LineAnchor | undefined {
  const first = run[0];
  if (first === undefined || Math.abs(Math.sin(first.angle)) > FLAT || Math.cos(first.angle) < 0) {
    return undefined;
  }
  const extent = runExtent(run);
  const others = lines.filter((line) => line.id !== first.lineId).map((line) => line.box);
  const align = lineAlignment(extent.box, others, pageBox, first.size);
  return align === 'left' ? undefined : { align, width: extent.width };
}

/** The replacement that already covers one of these words on a page (D-062 § 2). */
export function replacementAt(
  edits: readonly Edit[],
  page: number,
  words: readonly EditorWord[],
): ReplaceEdit | undefined {
  const glyphs = new Set(words.flatMap((word) => word.glyphIds));
  return edits.find(
    (edit): edit is ReplaceEdit =>
      edit.kind === 'replace' && edit.page === page && edit.glyphIds.some((id) => glyphs.has(id)),
  );
}

/**
 * Whether a new text, `width` points long from `start`, runs over a word of its line that
 * stays (a run that ends before another font or a column), or past the edge of the page
 * (A4). Nothing is cut: the panel only says so.
 */
export function replaceOverflow(
  words: readonly EditorWord[],
  run: readonly EditorWord[],
  start: Point,
  width: number,
  pageBox: Rect,
): 'words' | 'page' | undefined {
  const first = run[0];
  if (first === undefined) {
    return undefined;
  }
  const angle = first.angle;
  const from = along(start, angle);
  const to = from + width;
  const ids = new Set(run.map((word) => word.id));
  const covered = words.some(
    (word) =>
      word.lineId === first.lineId &&
      !ids.has(word.id) &&
      endAlong(word, angle) > from + 0.5 &&
      startAlong(word, angle) < to - 0.5,
  );
  if (covered) {
    return 'words';
  }
  const end = { x: start.x + width * Math.cos(angle), y: start.y + width * Math.sin(angle) };
  const inside = (point: Point): boolean =>
    point.x >= pageBox.x0 - 0.5 &&
    point.x <= pageBox.x1 + 0.5 &&
    point.y >= pageBox.y0 - 0.5 &&
    point.y <= pageBox.y1 + 0.5;
  return inside(start) && inside(end) ? undefined : 'page';
}
