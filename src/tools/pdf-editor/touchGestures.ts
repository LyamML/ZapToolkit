import type { Point } from '../../engines/pdf/content/Geometry';
import { MAX_ZOOM } from './editorHelpers';

/**
 * The arithmetic of the fingers on the page, on a phone (D-062 § 4): two fingers zoom, one
 * finger pans, unless a drawing tool takes it; a finger that hardly moves is a tap.
 */

/** A finger that moves less than this, in CSS pixels, taps. */
export const TAP_SLOP = 8;
/** The smallest zoom of a pinch: the whole width of an A4 page on a small phone. */
export const PINCH_MIN = 0.25;

/** How far apart the first two fingers are, and the point half-way. */
export function spreadOf(
  points: readonly Point[],
): { readonly distance: number; readonly centre: Point } | undefined {
  const [first, second] = points;
  if (first === undefined || second === undefined) {
    return undefined;
  }
  return {
    distance: Math.hypot(second.x - first.x, second.y - first.y),
    centre: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
  };
}

/** The zoom a pinch gives: in proportion of the spread of the fingers, rounded to 1 %. */
export function pinchZoom(start: number, startDistance: number, distance: number): number {
  if (startDistance <= 0) {
    return start;
  }
  const zoom = (start * distance) / startDistance;
  return Math.round(Math.min(MAX_ZOOM, Math.max(PINCH_MIN, zoom)) * 100) / 100;
}

/**
 * How far to scroll so that a point of the page, `unit` (CSS pixels at 100 %), is under the
 * fingers again (`client`) once the page, now at `pageTopLeft`, is drawn at `zoom`.
 */
export function scrollToKeep(unit: Point, client: Point, pageTopLeft: Point, zoom: number): Point {
  return {
    x: pageTopLeft.x + unit.x * zoom - client.x,
    y: pageTopLeft.y + unit.y * zoom - client.y,
  };
}

/** Whether a finger went far enough to pan rather than tap. */
export function travelled(from: Point, to: Point): boolean {
  return Math.hypot(to.x - from.x, to.y - from.y) > TAP_SLOP;
}
