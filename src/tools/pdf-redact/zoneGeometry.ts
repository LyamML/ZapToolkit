import type { Point, Rect } from '../../engines/pdf/content/Geometry';

/** The smallest zone, in PDF points: a zone thinner than this is a click, not a box. */
export const MIN_ZONE = 3;
/** A zone made with the keyboard (Enter on the page): wide and one line high. */
export const KEYBOARD_ZONE = { width: 120, height: 18 } as const;

/** The PDF rectangle between two points, in any order. */
export function rectBetween(first: Point, second: Point): Rect {
  return {
    x0: Math.min(first.x, second.x),
    y0: Math.min(first.y, second.y),
    x1: Math.max(first.x, second.x),
    y1: Math.max(first.y, second.y),
  };
}

/** The part of a rectangle inside the page. */
export function clampTo(rect: Rect, box: Rect): Rect {
  return {
    x0: Math.min(box.x1, Math.max(box.x0, rect.x0)),
    y0: Math.min(box.y1, Math.max(box.y0, rect.y0)),
    x1: Math.min(box.x1, Math.max(box.x0, rect.x1)),
    y1: Math.min(box.y1, Math.max(box.y0, rect.y1)),
  };
}

/** Whether a rectangle is big enough to be a zone. */
export function isZone(rect: Rect): boolean {
  return rect.x1 - rect.x0 >= MIN_ZONE && rect.y1 - rect.y0 >= MIN_ZONE;
}

/** The zone moved, kept whole inside the page: it stops at the edge instead of shrinking. */
export function moveWithin(rect: Rect, dx: number, dy: number, box: Rect): Rect {
  const width = rect.x1 - rect.x0;
  const height = rect.y1 - rect.y0;
  const x0 = Math.min(box.x1 - width, Math.max(box.x0, rect.x0 + dx));
  const y0 = Math.min(box.y1 - height, Math.max(box.y0, rect.y0 + dy));
  return { x0, y0, x1: x0 + width, y1: y0 + height };
}

/** The zone with its right and top edges moved (Alt and the arrows), never below the minimum. */
export function growWithin(rect: Rect, dx: number, dy: number, box: Rect): Rect {
  return {
    x0: rect.x0,
    y0: rect.y0,
    x1: Math.min(box.x1, Math.max(rect.x0 + MIN_ZONE, rect.x1 + dx)),
    y1: Math.min(box.y1, Math.max(rect.y0 + MIN_ZONE, rect.y1 + dy)),
  };
}

/** The corners of a zone a handle can hold. */
export type Corner = 'nw' | 'ne' | 'sw' | 'se';

/** The zone with one corner dragged to a point; the opposite corner stays. */
export function dragCorner(rect: Rect, corner: Corner, point: Point, box: Rect): Rect {
  // In PDF space y goes up: "north" is the top edge, y1.
  const fixed: Point = {
    x: corner === 'nw' || corner === 'sw' ? rect.x1 : rect.x0,
    y: corner === 'nw' || corner === 'ne' ? rect.y0 : rect.y1,
  };
  const target: Point = {
    x: Math.min(box.x1, Math.max(box.x0, point.x)),
    y: Math.min(box.y1, Math.max(box.y0, point.y)),
  };
  return rectBetween(fixed, target);
}

/** The whole page (A5). */
export function wholePage(box: Rect): Rect {
  return { ...box };
}

/** A zone in the middle of the page, for the keyboard. */
export function centredZone(box: Rect): Rect {
  const cx = (box.x0 + box.x1) / 2;
  const cy = (box.y0 + box.y1) / 2;
  const width = Math.min(KEYBOARD_ZONE.width, box.x1 - box.x0);
  const height = Math.min(KEYBOARD_ZONE.height, box.y1 - box.y0);
  return {
    x0: cx - width / 2,
    y0: cy - height / 2,
    x1: cx + width / 2,
    y1: cy + height / 2,
  };
}
