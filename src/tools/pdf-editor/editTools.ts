import { union, type Point, type Rect } from '../../engines/pdf/content/Geometry';
import type { Edit, FieldValue, FontSelection, TextStyle } from '../../engines/pdf/edit/EditPlan';
import type { EditorWord, FontSummary } from '../../engines/pdf/edit/PdfEditorDocument';
import { LINE_HEIGHT } from '../../engines/pdf/edit/TextPainter';
import { moveRect, rectBetween } from './geometry';

/** The CSS fonts that stand for a PDF font on screen; the saved file has the real one. */
export const SCREEN_FAMILIES = {
  sans: '"Zap Liberation Sans", Arial, Helvetica, sans-serif',
  serif: '"Zap Liberation Serif", "Times New Roman", Times, serif',
  mono: '"Zap Liberation Mono", "Courier New", Courier, monospace',
} as const;

/** Average width of a character, as a share of the size: enough to box a text on screen. */
const CHAR_WIDTH = 0.55;

let counter = 0;
/** A new id for an edit, unique in the session. */
export function newEditId(kind: string): string {
  counter += 1;
  return `${kind}-${String(counter)}-${String(Date.now())}`;
}

/** The box a text takes on the page, from its baseline origin (no rotation). */
export function textBox(text: string, origin: Point, size: number): Rect {
  const lines = text.split('\n');
  const longest = Math.max(1, ...lines.map((line) => line.length));
  return {
    x0: origin.x,
    y0: origin.y - size * 0.25 - (lines.length - 1) * size * LINE_HEIGHT,
    x1: origin.x + longest * size * CHAR_WIDTH,
    y1: origin.y + size * 0.8,
  };
}

/** Where an edit is, to pick it with a click and to frame it. */
export function boundsOf(edit: Edit, words: readonly EditorWord[] = []): Rect {
  switch (edit.kind) {
    case 'whiteout':
    case 'image':
    case 'annotation':
      return edit.rect;
    case 'text':
      return textBox(edit.text, edit.origin, edit.style.size);
    case 'replace': {
      const boxes = words
        .filter((word) => word.glyphIds.some((id) => edit.glyphIds.includes(id)))
        .map((word) => word.box);
      const written = textBox(edit.text, edit.origin, edit.style.size);
      return boxes.length === 0 ? written : union(boxes.reduce(union), written);
    }
  }
}

function contains(rect: Rect, point: Point, slack: number): boolean {
  return (
    point.x >= rect.x0 - slack &&
    point.x <= rect.x1 + slack &&
    point.y >= rect.y0 - slack &&
    point.y <= rect.y1 + slack
  );
}

/** The edit under a point, the one drawn last first. */
export function editAt(
  edits: readonly Edit[],
  page: number,
  point: Point,
  words: readonly EditorWord[],
): Edit | undefined {
  for (let index = edits.length - 1; index >= 0; index -= 1) {
    const edit = edits[index];
    if (edit !== undefined && edit.page === page && contains(boundsOf(edit, words), point, 2)) {
      return edit;
    }
  }
  return undefined;
}

/** The word under a point. */
export function wordAt(words: readonly EditorWord[], point: Point): EditorWord | undefined {
  return words.find((word) => contains(word.box, point, 1));
}

/** The words of the same line of text as a word (A1). */
export function lineOf(words: readonly EditorWord[], word: EditorWord): EditorWord[] {
  return words.filter((other) => other.lineId === word.lineId);
}

/** Moves an edit by a distance in PDF points; a replaced text stays where the old one was. */
export function moveEdit(edit: Edit, dx: number, dy: number): Edit {
  switch (edit.kind) {
    case 'replace':
      return edit;
    case 'text':
      return { ...edit, origin: { x: edit.origin.x + dx, y: edit.origin.y + dy } };
    case 'whiteout':
    case 'image':
      return { ...edit, rect: moveRect(edit.rect, dx, dy) };
    case 'annotation':
      return {
        ...edit,
        rect: moveRect(edit.rect, dx, dy),
        ...(edit.quads === undefined
          ? {}
          : { quads: edit.quads.map((quad) => moveRect(quad, dx, dy)) }),
        ...(edit.paths === undefined
          ? {}
          : {
              paths: edit.paths.map((path) =>
                path.map((point) => ({ x: point.x + dx, y: point.y + dy })),
              ),
            }),
      };
  }
}

/** One box per line of the words a drag went over, for highlight, underline, strike (A12). */
export function quadsUnder(words: readonly EditorWord[], area: Rect): Rect[] {
  const byLine = new Map<string, Rect>();
  for (const word of words) {
    const box = word.box;
    if (box.x1 >= area.x0 && box.x0 <= area.x1 && box.y1 >= area.y0 && box.y0 <= area.y1) {
      const known = byLine.get(word.lineId);
      byLine.set(word.lineId, known === undefined ? box : union(known, box));
    }
  }
  return [...byLine.values()];
}

/** The rectangle of a drag, at least a few points wide so a click still gives a shape. */
export function dragRect(from: Point, to: Point, minimum = 4): Rect {
  const rect = rectBetween(from, to);
  return {
    x0: rect.x0,
    y0: rect.y0,
    x1: Math.max(rect.x1, rect.x0 + minimum),
    y1: Math.max(rect.y1, rect.y0 + minimum),
  };
}

/** The font a new text starts in (A5): the most used reusable font of the document, else Sans. */
export function defaultFont(fonts: readonly FontSummary[]): FontSelection {
  const reusable = fonts.find((font) => font.status === 'reusable');
  return reusable === undefined
    ? { kind: 'zap', family: 'sans', bold: false, italic: false }
    : { kind: 'document', fontKey: reusable.key };
}

/** The CSS font of a style on screen: the closest family, weight and slant. */
export function screenFont(
  font: FontSelection,
  fonts: readonly FontSummary[],
): { readonly family: string; readonly bold: boolean; readonly italic: boolean } {
  if (font.kind === 'zap') {
    return { family: SCREEN_FAMILIES[font.family], bold: font.bold, italic: font.italic };
  }
  const known = fonts.find((candidate) => candidate.key === font.fontKey);
  return known === undefined
    ? { family: SCREEN_FAMILIES.sans, bold: false, italic: false }
    : { family: SCREEN_FAMILIES[known.family], bold: known.bold, italic: known.italic };
}

export const DEFAULT_TEXT_STYLE: Omit<TextStyle, 'font'> = { size: 12, colour: [0.11, 0.1, 0.08] };

/** The value of the font list: a font of the document by key, or a Zap family. */
export function fontValue(font: FontSelection): string {
  return font.kind === 'document' ? `doc:${font.fontKey}` : `zap:${font.family}`;
}

export function fontOfValue(value: string, bold: boolean, italic: boolean): FontSelection {
  if (value.startsWith('doc:')) {
    return { kind: 'document', fontKey: value.slice(4) };
  }
  const family = value.slice(4);
  return {
    kind: 'zap',
    family: family === 'serif' || family === 'mono' ? family : 'sans',
    bold,
    italic,
  };
}

/** Whether a field has a value the user would call "filled". */
export function isFilled(value: FieldValue): boolean {
  return typeof value === 'boolean'
    ? value
    : typeof value === 'string'
      ? value !== ''
      : value.length > 0;
}

/**
 * Whether a replacing text, `width` points wide, runs over the next word of its line (A4).
 * The text is not cut: the panel only says so.
 */
export function overflowsNext(
  words: readonly EditorWord[],
  chosen: readonly EditorWord[],
  width: number,
): boolean {
  const first = chosen[0];
  if (first === undefined) {
    return false;
  }
  const ids = new Set(chosen.map((word) => word.id));
  const end = Math.max(...chosen.map((word) => word.box.x1));
  const next = lineOf(words, first)
    .filter((word) => !ids.has(word.id) && word.box.x0 >= end - 0.5)
    .reduce<EditorWord | undefined>(
      (best, word) => (best === undefined || word.box.x0 < best.box.x0 ? word : best),
      undefined,
    );
  return next !== undefined && first.origin.x + width > next.box.x0 + 0.5;
}

/** Width of a text on screen in points, from the canvas when it can measure, else a guess. */
export function textWidth(text: string, size: number, cssFamily: string, bold: boolean): number {
  const context =
    typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (context === null) {
    return text.length * size * CHAR_WIDTH;
  }
  context.font = `${bold ? '700 ' : ''}${String(size)}px ${cssFamily}`;
  return context.measureText(text).width;
}

/** The word before or after another in reading order (keyboard walk of "Replace text"). */
export function wordStep(
  words: readonly EditorWord[],
  current: EditorWord | undefined,
  by: 1 | -1,
): EditorWord | undefined {
  if (words.length === 0) {
    return undefined;
  }
  const index = current === undefined ? -1 : words.findIndex((word) => word.id === current.id);
  if (index < 0) {
    return by === 1 ? words[0] : words[words.length - 1];
  }
  return words[(index + by + words.length) % words.length];
}

/** A rectangle of a given size in the middle of a page (an object placed with Enter). */
export function centredRect(
  pageWidth: number,
  pageHeight: number,
  width: number,
  height: number,
): Rect {
  const x0 = (pageWidth - width) / 2;
  const y0 = (pageHeight - height) / 2;
  return { x0, y0, x1: x0 + width, y1: y0 + height };
}

/** Objects can be resized from their bottom-right corner: text, image, signature. */
export function isResizable(edit: Edit): boolean {
  return edit.kind === 'text' || edit.kind === 'image';
}

/**
 * Moves the bottom-right corner of an object by (dx, dy) points (y up, as in the PDF). An
 * image keeps its proportions when asked; a text changes its size in proportion of the width.
 */
export function resizeEdit(edit: Edit, dx: number, dy: number, keepRatio = true): Edit {
  if (edit.kind === 'image') {
    const width = edit.rect.x1 - edit.rect.x0;
    const height = edit.rect.y1 - edit.rect.y0;
    const nextWidth = Math.max(4, width + dx);
    const nextHeight = keepRatio ? (nextWidth * height) / width : Math.max(4, height - dy);
    return {
      ...edit,
      rect: {
        x0: edit.rect.x0,
        y0: edit.rect.y1 - nextHeight,
        x1: edit.rect.x0 + nextWidth,
        y1: edit.rect.y1,
      },
    };
  }
  if (edit.kind === 'text') {
    const box = textBox(edit.text, edit.origin, edit.style.size);
    const width = Math.max(1, box.x1 - box.x0);
    const size = Math.min(144, Math.max(4, (edit.style.size * (width + dx)) / width));
    return { ...edit, style: { ...edit.style, size: Math.round(size * 2) / 2 } };
  }
  return edit;
}
