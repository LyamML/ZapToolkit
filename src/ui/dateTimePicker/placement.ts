/** A box in the window, as `getBoundingClientRect` gives it. */
export interface Box {
  readonly top: number;
  readonly bottom: number;
  readonly right: number;
}

export interface PlacementInput {
  /** The button that opened the window. */
  readonly anchor: Box;
  readonly width: number;
  readonly height: number;
  readonly viewWidth: number;
  readonly viewHeight: number;
}

/** Between the button and the window. */
const GAP = 8;
/** Kept free along the edges of the window of the browser. */
const MARGIN = 8;

/**
 * Where the picker goes on a computer: under its button, right edges lined up; above it
 * when it lacks room below; and when it fits on neither side, as low as it can while
 * staying whole on screen (it may then cover its button). Never off the left or right.
 */
export function placement({ anchor, width, height, viewWidth, viewHeight }: PlacementInput): {
  readonly top: number;
  readonly left: number;
} {
  const left = Math.max(MARGIN, Math.min(anchor.right - width, viewWidth - width - MARGIN));
  const below = anchor.bottom + GAP;
  const above = anchor.top - GAP - height;
  let top: number;
  if (below + height <= viewHeight - MARGIN) top = below;
  else if (above >= MARGIN) top = above;
  else top = Math.max(MARGIN, viewHeight - height - MARGIN);
  return { top, left };
}
