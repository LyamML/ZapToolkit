import { union, type Point, type Rect } from '../../engines/pdf/content/Geometry';
import type { Edit, FieldValue, FontSelection, TextStyle } from '../../engines/pdf/edit/EditPlan';
import type { EditorWord, FontSummary } from '../../engines/pdf/edit/PdfEditorDocument';
import { LINE_HEIGHT } from '../../engines/pdf/edit/TextPainter';
import { moveRect, rectBetween } from './geometry';

/** The CSS fonts that stand for a PDF font on screen; the saved file has the real one. */
export const SCREEN_FAMILIES = {
  sans: '"Zap Liberation Sans", Arial, Helvetica, sans-serif',
  serif: '"Times New Roman", Times, serif',
  mono: '"Courier New", Courier, monospace',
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
