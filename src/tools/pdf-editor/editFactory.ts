import { union, type Point, type Rect } from '../../engines/pdf/content/Geometry';
import type {
  AnnotationEdit,
  Colour,
  ImageEdit,
  TextStyle,
  WhiteoutEdit,
} from '../../engines/pdf/edit/EditPlan';
import { dragRect, newEditId } from './editTools';
import type { AnnotateSettings, PendingImage } from './editorTypes';
import { colourOfHex } from './geometry';

/** Width of a signature when placed, in points (about 5 cm). */
export const SIGNATURE_WIDTH = 140;
/** A whiteout area placed with Enter, in points. */
export const KEY_WHITEOUT = { width: 160, height: 36 } as const;
/** A shape placed with Enter, in points. */
export const KEY_SHAPE = { width: 120, height: 60 } as const;
/** Height of a highlight swiped flat along a line, in points (a line of 11 to 12 pt text). */
export const HIGHLIGHT_BAND = 14;
/** Below this, a drag is a slip of the hand, not a shape. */
const MIN_DRAG = 3;

interface PageSize {
  readonly width: number;
  readonly height: number;
}

/** The middle of a page. */
export function centreOf(frame: PageSize): Point {
  return { x: frame.width / 2, y: frame.height / 2 };
}

/** An image or a signature centred on a point, reduced to fit the page when needed (A6). */
export function imageAt(
  pending: PendingImage,
  frame: PageSize,
  page: number,
  point: Point,
): ImageEdit {
  const natural = pending.signature
    ? SIGNATURE_WIDTH
    : Math.min((pending.width * 72) / 96, frame.width * 0.4);
  const width = Math.max(8, natural);
  const height = (width * pending.height) / Math.max(1, pending.width);
  return {
    kind: 'image',
    id: newEditId('image'),
    page,
    rect: {
      x0: point.x - width / 2,
      y0: point.y - height / 2,
      x1: point.x + width / 2,
      y1: point.y + height / 2,
    },
    format: pending.format,
    bytes: pending.bytes,
    rotation: 0,
    opacity: 1,
    signature: pending.signature,
  };
}

/** A comment whose icon has its top-left corner on the point. */
export function noteAt(page: number, point: Point, colour: string): AnnotationEdit {
  return {
    kind: 'annotation',
    id: newEditId('note'),
    page,
    type: 'note',
    rect: { x0: point.x, y0: point.y - 20, x1: point.x + 20, y1: point.y },
    colour: colourOfHex(colour),
    opacity: 1,
    width: 1,
    contents: '',
  };
}

/** A highlight, underline or strike-out over the boxes of the words it covers. */
export function markAnnotation(
  settings: AnnotateSettings,
  page: number,
  quads: readonly Rect[],
): AnnotationEdit | undefined {
  const type = settings.tool;
  if ((type !== 'highlight' && type !== 'underline' && type !== 'strike') || quads.length === 0) {
    return undefined;
  }
  return {
    kind: 'annotation',
    id: newEditId(type),
    page,
    type,
    rect: quads.reduce(union),
    quads,
    colour: colourOfHex(settings.colour),
    opacity: settings.opacity,
    width: 1,
  };
}

/**
 * The free highlighter: the area dragged, anywhere on the page, over text or not (a scan, a
 * drawing). A flat swipe along a line gives a band one line high; a drag too short to mean
 * anything gives nothing.
 */
export function areaHighlight(
  settings: AnnotateSettings,
  page: number,
  from: Point,
  to: Point,
): AnnotationEdit | undefined {
  if (settings.tool !== 'highlight' || Math.abs(to.x - from.x) < MIN_DRAG) {
    return undefined;
  }
  const area = dragRect(from, to, 0);
  if (area.y1 - area.y0 >= HIGHLIGHT_BAND / 2) {
    return markAnnotation(settings, page, [area]);
  }
  const middle = (area.y0 + area.y1) / 2;
  return markAnnotation(settings, page, [
    { x0: area.x0, y0: middle - HIGHLIGHT_BAND / 2, x1: area.x1, y1: middle + HIGHLIGHT_BAND / 2 },
  ]);
}

/** A shape drawn from one point to another; `undefined` for a drag too short to mean one. */
export function shapeAnnotation(
  settings: AnnotateSettings,
  page: number,
  from: Point,
  to: Point,
): AnnotationEdit | undefined {
  const common = {
    kind: 'annotation',
    id: newEditId(settings.shape),
    page,
    type: settings.shape,
    colour: colourOfHex(settings.colour),
    opacity: settings.opacity,
    width: settings.width,
  } as const;
  const box = dragRect(from, to, 0);
  if (settings.shape === 'line' || settings.shape === 'arrow') {
    if (Math.hypot(to.x - from.x, to.y - from.y) < MIN_DRAG) {
      return undefined;
    }
    const pad = settings.width * 3;
    return {
      ...common,
      rect: { x0: box.x0 - pad, y0: box.y0 - pad, x1: box.x1 + pad, y1: box.y1 + pad },
      paths: [[from, to]],
    };
  }
  return box.x1 - box.x0 < MIN_DRAG || box.y1 - box.y0 < MIN_DRAG
    ? undefined
    : { ...common, rect: box };
}

/** A stroke of the pen; `undefined` below two points. */
export function inkAnnotation(
  settings: AnnotateSettings,
  page: number,
  points: readonly Point[],
): AnnotationEdit | undefined {
  if (points.length < 2) {
    return undefined;
  }
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const pad = settings.width;
  return {
    kind: 'annotation',
    id: newEditId('ink'),
    page,
    type: 'ink',
    rect: {
      x0: Math.min(...xs) - pad,
      y0: Math.min(...ys) - pad,
      x1: Math.max(...xs) + pad,
      y1: Math.max(...ys) + pad,
    },
    paths: [points.slice()],
    colour: colourOfHex(settings.colour),
    opacity: settings.opacity,
    width: settings.width,
  };
}

/** A whiteout area; `undefined` for a box too small to cover anything. */
export function whiteoutEdit(page: number, rect: Rect, colour: Colour): WhiteoutEdit | undefined {
  return rect.x1 - rect.x0 < MIN_DRAG || rect.y1 - rect.y0 < MIN_DRAG
    ? undefined
    : { kind: 'whiteout', id: newEditId('whiteout'), page, rect, colour };
}

/**
 * An annotation placed with Enter in the middle of the page (spec § 6: every tool works from
 * the keyboard). Marks of text take the word given; the others are drawn at a set size.
 */
export function annotationAtCentre(
  settings: AnnotateSettings,
  page: number,
  frame: PageSize,
  wordBox: Rect | undefined,
): AnnotationEdit | undefined {
  const centre = centreOf(frame);
  const half = { x: KEY_SHAPE.width / 2, y: KEY_SHAPE.height / 2 };
  switch (settings.tool) {
    case 'highlight':
      return areaHighlight(
        settings,
        page,
        { x: centre.x - half.x, y: centre.y },
        { x: centre.x + half.x, y: centre.y },
      );
    case 'underline':
    case 'strike':
      return wordBox === undefined ? undefined : markAnnotation(settings, page, [wordBox]);
    case 'note':
      return noteAt(page, { x: centre.x - 10, y: centre.y + 10 }, settings.colour);
    case 'ink':
      return inkAnnotation(settings, page, [
        { x: centre.x - half.x, y: centre.y },
        { x: centre.x + half.x, y: centre.y },
      ]);
    case 'shape':
      return settings.shape === 'line' || settings.shape === 'arrow'
        ? shapeAnnotation(
            settings,
            page,
            { x: centre.x - half.x, y: centre.y },
            { x: centre.x + half.x, y: centre.y },
          )
        : shapeAnnotation(
            settings,
            page,
            { x: centre.x - half.x, y: centre.y - half.y },
            { x: centre.x + half.x, y: centre.y + half.y },
          );
  }
}

/** Where a new text starts so that its first line sits around a point. */
export function textOriginAt(point: Point, style: TextStyle): Point {
  return { x: point.x, y: point.y - style.size * 0.8 };
}
