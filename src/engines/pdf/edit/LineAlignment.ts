import type { Point, Rect } from '../content/Geometry';

/** How a line of text sits between the margins. */
export type LineAlign = 'left' | 'centre' | 'right';

/**
 * What keeps a replaced line in place (D-062 § 3): a centred line keeps its centre, a
 * right-aligned one its right edge. `width` is the length of the old text along its baseline,
 * from its start: the centre is half-way, the right edge at the end. No anchor: the new text
 * starts where the old one did.
 */
export interface LineAnchor {
  readonly align: 'centre' | 'right';
  readonly width: number;
}

/** Edges closer than this share of the text size are the same edge (rounding of the maker). */
const EDGE_TOLERANCE = 0.3;
/** Lines centred together are stacked: no further apart than this many text sizes. */
const GROUP_DISTANCE = 3;

/**
 * Guesses the alignment of a line of horizontal text from the page (D-062 § 3):
 * - on the left edge of another line, it is left-aligned, even when it also ends on a right
 *   edge (a full line of a justified paragraph);
 * - its centre on the centre of the page, or on the centre of a line just above or below that
 *   starts elsewhere: centred;
 * - on the right edge of another line: right-aligned;
 * - anything else stays left-aligned, as before.
 * `others` are the boxes of the other lines of the page, `page` its visible box.
 */
export function lineAlignment(
  line: Rect,
  others: readonly Rect[],
  page: Rect,
  size: number,
): LineAlign {
  const tolerance = Math.max(1.5, size * EDGE_TOLERANCE);
  const near = (a: number, b: number): boolean => Math.abs(a - b) <= tolerance;
  const centre = (box: Rect): number => (box.x0 + box.x1) / 2;
  const leftEdge = others.some((other) => near(other.x0, line.x0));
  const rightEdge = others.some((other) => near(other.x1, line.x1));
  if (leftEdge) {
    return 'left';
  }
  if (near(centre(line), centre(page))) {
    return 'centre';
  }
  if (rightEdge) {
    return 'right';
  }
  const centredGroup = others.some(
    (other) =>
      near(centre(other), centre(line)) && Math.abs(other.y0 - line.y0) <= size * GROUP_DISTANCE,
  );
  return centredGroup ? 'centre' : 'left';
}

/** The point a replaced line holds on to: its start, its centre or its right edge. */
export function anchorPoint(origin: Point, angle: number, anchor: LineAnchor | undefined): Point {
  if (anchor === undefined) {
    return origin;
  }
  const along = anchor.align === 'centre' ? anchor.width / 2 : anchor.width;
  return { x: origin.x + along * Math.cos(angle), y: origin.y + along * Math.sin(angle) };
}

/**
 * Where a new text `width` points long starts so that it keeps the anchor of the old one,
 * along the direction of the text (a turned line moves along its own baseline).
 */
export function alignedStart(
  origin: Point,
  angle: number,
  anchor: LineAnchor | undefined,
  width: number,
): Point {
  if (anchor === undefined) {
    return origin;
  }
  const point = anchorPoint(origin, angle, anchor);
  const back = anchor.align === 'centre' ? width / 2 : width;
  return { x: point.x - back * Math.cos(angle), y: point.y - back * Math.sin(angle) };
}
