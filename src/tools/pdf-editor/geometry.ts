import type { Point, Rect } from '../../engines/pdf/content/Geometry';

/** A pdf.js viewport transform: PDF user space to CSS pixels of the drawn page. */
export type ViewTransform = readonly [number, number, number, number, number, number];

/** The matrix of a pdf.js viewport as a transform; a malformed one is the identity. */
export function viewTransformOf(values: readonly number[]): ViewTransform {
  const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] =
    values.length === 6 && values.every(Number.isFinite) ? values : [];
  return [a, b, c, d, e, f];
}

export function toScreen(transform: ViewTransform, point: Point): Point {
  const [a, b, c, d, e, f] = transform;
  return { x: a * point.x + c * point.y + e, y: b * point.x + d * point.y + f };
}

export function toPdf(transform: ViewTransform, point: Point): Point {
  const [a, b, c, d, e, f] = transform;
  const det = a * d - b * c;
  const x = point.x - e;
  const y = point.y - f;
  return { x: (d * x - c * y) / det, y: (a * y - b * x) / det };
}

/** The CSS box of a PDF rectangle (the page may be rotated: the box contains its corners). */
export function screenBox(
  transform: ViewTransform,
  rect: Rect,
): {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
} {
  const corners = [
    toScreen(transform, { x: rect.x0, y: rect.y0 }),
    toScreen(transform, { x: rect.x1, y: rect.y1 }),
    toScreen(transform, { x: rect.x0, y: rect.y1 }),
    toScreen(transform, { x: rect.x1, y: rect.y0 }),
  ];
  const xs = corners.map((corner) => corner.x);
  const ys = corners.map((corner) => corner.y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  return { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
}

/** The PDF rectangle between two points, in any order. */
export function rectBetween(first: Point, second: Point): Rect {
  return {
    x0: Math.min(first.x, second.x),
    y0: Math.min(first.y, second.y),
    x1: Math.max(first.x, second.x),
    y1: Math.max(first.y, second.y),
  };
}

export function moveRect(rect: Rect, dx: number, dy: number): Rect {
  return { x0: rect.x0 + dx, y0: rect.y0 + dy, x1: rect.x1 + dx, y1: rect.y1 + dy };
}

/** The SVG `transform` attribute of the whole overlay: everything inside is in PDF units. */
export function svgMatrix(transform: ViewTransform): string {
  return `matrix(${transform.map((value) => String(value)).join(' ')})`;
}

/** `#rrggbb` from a colour of 0 to 1 components. */
export function hexColour(colour: readonly [number, number, number]): string {
  return `#${colour
    .map((value) =>
      Math.round(Math.min(1, Math.max(0, value)) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

export function colourOfHex(hex: string): readonly [number, number, number] {
  const match = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (match === null) {
    return [0, 0, 0];
  }
  return [1, 2, 3].map((group) => Number.parseInt(match[group] ?? '0', 16) / 255) as [
    number,
    number,
    number,
  ];
}

/** Millimetres of a length in PDF points (1/72 in). */
export function millimetres(points: number): number {
  return Math.round((points * 25.4) / 72);
}
