import type { ImageSize } from './ImageSignature';
import type { CropBox } from './ResizePlan';

/** The mirror line: upright, level, or one of each (four parts). */
export type SymmetryAxis = 'vertical' | 'horizontal' | 'both';

/** Which side of the line is kept: left or top (`start`), right or bottom (`end`). */
export type KeptSide = 'start' | 'end';

export interface MirrorLine {
  /** Place of the line, from 0 (left or top) to 1 (right or bottom). */
  readonly position: number;
  readonly keep: KeptSide;
}

export interface SymmetrySettings {
  readonly axis: SymmetryAxis;
  /** The upright line, used by `vertical` and `both`. */
  readonly column: MirrorLine;
  /** The level line, used by `horizontal` and `both`. */
  readonly row: MirrorLine;
  /** Crops what has no counterpart on the other side of the line: both sides are equal. */
  readonly even: boolean;
}

/** A run of pixels along one side: where it is read, where it is drawn, and whether reversed. */
export interface MirrorStrip {
  readonly from: number;
  readonly to: number;
  readonly length: number;
  readonly flipped: boolean;
}

/** How to draw the result: every column strip crossed with every row strip, then the crop. */
export interface SymmetryPlan {
  readonly columns: readonly MirrorStrip[];
  readonly rows: readonly MirrorStrip[];
  readonly frame: CropBox;
}

/**
 * The line stays this far from the edges: a thinner kept side would be reflected hundreds of
 * times, and the handle would leave the image.
 */
export const LINE_MARGIN = 0.05;

export function clampLine(position: number): number {
  return Math.min(1 - LINE_MARGIN, Math.max(LINE_MARGIN, position));
}

interface Side {
  readonly strips: readonly MirrorStrip[];
  readonly start: number;
  readonly length: number;
}

const untouched = (length: number): Side => ({
  strips: [{ from: 0, to: 0, length, flipped: false }],
  start: 0,
  length,
});

/**
 * Reflects one side of the image. Past the first reflection, the kept part is reflected again
 * and again up to the edge, so the result has the size of the image and no empty area.
 */
function mirrored(length: number, line: MirrorLine, even: boolean): Side {
  const position = clampLine(line.position);
  const share = line.keep === 'start' ? position : 1 - position;
  const kept = Math.max(Math.ceil(length * LINE_MARGIN), Math.round(length * share));

  // Worked out with the start kept; for the end, everything is then read from the other edge.
  const strips: MirrorStrip[] = [];
  for (let to = 0, flipped = false; to < length; to += kept, flipped = !flipped) {
    const run = Math.min(kept, length - to);
    strips.push({ from: flipped ? kept - run : 0, to, length: run, flipped });
  }
  const atEnd = line.keep === 'end';
  const half = Math.min(kept, length - kept);
  const cropped = even && half > 0;
  const start = cropped ? kept - half : 0;
  const shown = cropped ? half * 2 : length;
  return {
    strips: atEnd
      ? strips.map((strip) => ({
          ...strip,
          from: length - strip.from - strip.length,
          to: length - strip.to - strip.length,
        }))
      : strips,
    start: atEnd ? length - start - shown : start,
    length: shown,
  };
}

/** Works out a symmetry in whole pixels, so that no seam shows between the parts. */
export function planSymmetry(size: ImageSize, settings: SymmetrySettings): SymmetryPlan {
  const { axis, even } = settings;
  const across =
    axis === 'horizontal' ? untouched(size.width) : mirrored(size.width, settings.column, even);
  const down =
    axis === 'vertical' ? untouched(size.height) : mirrored(size.height, settings.row, even);
  return {
    columns: across.strips,
    rows: down.strips,
    frame: { x: across.start, y: down.start, width: across.length, height: down.length },
  };
}
