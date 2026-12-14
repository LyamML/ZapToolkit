import type { PlacedGlyph, Rgb } from './ContentInterpreter';
import { union, type Point, type Rect } from './Geometry';

/** A word as the user sees it: glyphs of one stream and one text block, side by side. */
export interface TextWord {
  readonly id: string;
  readonly glyphIds: readonly string[];
  readonly text: string;
  readonly box: Rect;
  readonly origin: Point;
  readonly angle: number;
  readonly size: number;
  readonly fontKey: string;
  readonly fill: Rgb;
  readonly stream: string;
  readonly block: number;
  readonly lineId: string;
}

export interface TextLine {
  readonly id: string;
  readonly wordIds: readonly string[];
  readonly text: string;
  readonly box: Rect;
}

export interface TextLayout {
  readonly words: readonly TextWord[];
  readonly lines: readonly TextLine[];
}

/**
 * Spaces that end a word. No-break spaces do not: "1 200,00 €" written with them, as French
 * amounts are, stays one word.
 */
const WORD_BREAK = /^[ \t\r\n\u3000]+$/u;
/** A gap wider than this share of the text size starts a new word. */
const WORD_GAP = 0.3;
/** Baselines closer than this share of the text size are the same line. */
const SAME_LINE = 0.3;

function baselineOffset(first: Point, second: Point, angle: number): number {
  // Distance between the two points across the baseline direction.
  return Math.abs(-(second.x - first.x) * Math.sin(angle) + (second.y - first.y) * Math.cos(angle));
}

function alongOffset(first: Point, second: Point, angle: number): number {
  return (second.x - first.x) * Math.cos(angle) + (second.y - first.y) * Math.sin(angle);
}

function glyphLength(glyph: PlacedGlyph): number {
  const width = glyph.box.x1 - glyph.box.x0;
  const height = glyph.box.y1 - glyph.box.y0;
  return Math.abs(Math.cos(glyph.angle)) >= Math.abs(Math.sin(glyph.angle)) ? width : height;
}

/**
 * Groups the visible glyphs of a page into words and lines (spec, A1). A word never spans two
 * `BT … ET` blocks; a line does: the words of one stream drawn one after the other on one
 * baseline, whatever their blocks, since Word and browsers often write one block per word.
 * Invisible text (an OCR layer) is left out.
 */
export function layoutText(glyphs: readonly PlacedGlyph[]): TextLayout {
  const words: TextWord[] = [];
  let current: PlacedGlyph[] = [];

  const flush = (): void => {
    const first = current[0];
    if (first === undefined) {
      return;
    }
    let box = first.box;
    for (const glyph of current) {
      box = union(box, glyph.box);
    }
    words.push({
      id: first.id,
      glyphIds: current.map((glyph) => glyph.id),
      text: current.map((glyph) => glyph.text).join(''),
      box,
      origin: first.origin,
      angle: first.angle,
      size: first.size,
      fontKey: first.fontKey,
      fill: first.fill,
      stream: first.stream,
      block: first.block,
      lineId: '',
    });
    current = [];
  };

  for (const glyph of glyphs) {
    if (glyph.invisible) {
      continue;
    }
    if (WORD_BREAK.test(glyph.text)) {
      flush();
      continue;
    }
    const previous = current.at(-1);
    if (previous !== undefined) {
      const expected = {
        x: previous.origin.x + glyphLength(previous) * Math.cos(previous.angle),
        y: previous.origin.y + glyphLength(previous) * Math.sin(previous.angle),
      };
      const split =
        previous.stream !== glyph.stream ||
        previous.block !== glyph.block ||
        previous.fontKey !== glyph.fontKey ||
        Math.abs(previous.size - glyph.size) > previous.size * 0.05 ||
        baselineOffset(previous.origin, glyph.origin, previous.angle) > previous.size * SAME_LINE ||
        Math.abs(alongOffset(expected, glyph.origin, previous.angle)) > previous.size * WORD_GAP;
      if (split) {
        flush();
      }
    }
    current.push(glyph);
  }
  flush();
  return groupLines(words);
}

function groupLines(words: readonly TextWord[]): TextLayout {
  const lines: TextLine[] = [];
  const placed: TextWord[] = [];
  let line: TextWord[] = [];

  const close = (): void => {
    const first = line[0];
    if (first === undefined) {
      return;
    }
    let box = first.box;
    for (const word of line) {
      box = union(box, word.box);
      placed.push({ ...word, lineId: first.id });
    }
    // Reading order: blocks of one line are not always drawn from its start.
    const ordered = [...line].sort(
      (a, b) =>
        alongOffset(first.origin, a.origin, first.angle) -
        alongOffset(first.origin, b.origin, first.angle),
    );
    lines.push({
      id: first.id,
      wordIds: ordered.map((word) => word.id),
      text: ordered.map((word) => word.text).join(' '),
      box,
    });
    line = [];
  };

  for (const word of words) {
    const first = line[0];
    if (
      first !== undefined &&
      (first.stream !== word.stream ||
        baselineOffset(first.origin, word.origin, first.angle) > first.size * SAME_LINE)
    ) {
      close();
    }
    line.push(word);
  }
  close();
  return { words: placed, lines };
}
