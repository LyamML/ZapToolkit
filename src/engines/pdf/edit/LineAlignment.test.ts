import type { Rect } from '../content/Geometry';
import { alignedStart, anchorPoint, lineAlignment } from './LineAlignment';

const A4: Rect = { x0: 0, y0: 0, x1: 595, y1: 842 };

/** A line of text at a height, from x0 to x1, 10 points high. */
function line(x0: number, x1: number, y = 700): Rect {
  return { x0, y0: y - 2, x1, y1: y + 8 };
}

/** A left-aligned paragraph with its margins at 72 and 523. */
const PARAGRAPH: readonly Rect[] = [line(72, 523, 600), line(72, 523, 586), line(72, 410, 572)];

describe('lineAlignment', () => {
  it('keeps a line that starts on the left margin of the others to the left', () => {
    expect(lineAlignment(line(72, 300, 558), PARAGRAPH, A4, 10)).toBe('left');
  });

  it('keeps a full line of a justified paragraph to the left', () => {
    expect(lineAlignment(line(72, 523, 558), PARAGRAPH, A4, 10)).toBe('left');
  });

  it('finds a title centred on the page', () => {
    expect(lineAlignment(line(237.5, 357.5, 760), PARAGRAPH, A4, 10)).toBe('centre');
  });

  it('finds a centred line on a page with no other line', () => {
    expect(lineAlignment(line(200, 395), [], A4, 18)).toBe('centre');
  });

  it('finds lines centred together, away from the centre of the page', () => {
    const others = [line(110, 190, 712)];
    expect(lineAlignment(line(100, 200, 700), others, A4, 10)).toBe('centre');
  });

  it('does not take the centre of a far line for a centred group', () => {
    const others = [line(110, 190, 300)];
    expect(lineAlignment(line(100, 200, 700), others, A4, 10)).toBe('left');
  });

  it('finds a line that ends on the right margin of the others', () => {
    expect(lineAlignment(line(400, 523, 800), PARAGRAPH, A4, 10)).toBe('right');
  });

  it('keeps a lone line elsewhere to the left', () => {
    expect(lineAlignment(line(330, 346), PARAGRAPH, A4, 10)).toBe('left');
  });

  it('allows for a small error, in proportion of the size of the text', () => {
    expect(lineAlignment(line(239, 358, 760), PARAGRAPH, A4, 10)).toBe('centre');
    expect(lineAlignment(line(250, 358, 760), PARAGRAPH, A4, 10)).toBe('left');
  });

  it('works on a page whose box does not start at zero', () => {
    const box: Rect = { x0: 100, y0: 100, x1: 695, y1: 942 };
    expect(lineAlignment(line(337.5, 457.5), [], box, 10)).toBe('centre');
  });
});

describe('anchorPoint and alignedStart', () => {
  const origin = { x: 100, y: 700 };

  it('starts a left-aligned text where the old one started', () => {
    expect(anchorPoint(origin, 0, undefined)).toEqual(origin);
    expect(alignedStart(origin, 0, undefined, 80)).toEqual(origin);
  });

  it('keeps the centre of a centred line', () => {
    const anchor = { align: 'centre', width: 120 } as const;
    expect(anchorPoint(origin, 0, anchor)).toEqual({ x: 160, y: 700 });
    expect(alignedStart(origin, 0, anchor, 200)).toEqual({ x: 60, y: 700 });
    expect(alignedStart(origin, 0, anchor, 40)).toEqual({ x: 140, y: 700 });
  });

  it('keeps the right edge of a right-aligned line', () => {
    const anchor = { align: 'right', width: 120 } as const;
    expect(anchorPoint(origin, 0, anchor)).toEqual({ x: 220, y: 700 });
    expect(alignedStart(origin, 0, anchor, 50)).toEqual({ x: 170, y: 700 });
  });

  it('moves along the direction of a turned text', () => {
    const anchor = { align: 'centre', width: 100 } as const;
    const start = alignedStart(origin, Math.PI / 2, anchor, 60);
    expect(start.x).toBeCloseTo(100, 6);
    expect(start.y).toBeCloseTo(720, 6);
  });
});
