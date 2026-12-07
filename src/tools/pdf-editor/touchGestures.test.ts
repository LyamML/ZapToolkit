import { MAX_ZOOM } from './editorHelpers';
import { PINCH_MIN, pinchZoom, scrollToKeep, spreadOf, TAP_SLOP, travelled } from './touchGestures';

describe('touch gestures on the page (D-062 § 4)', () => {
  it('measures two fingers: how far apart, and their middle', () => {
    expect(
      spreadOf([
        { x: 0, y: 0 },
        { x: 30, y: 40 },
      ]),
    ).toEqual({ distance: 50, centre: { x: 15, y: 20 } });
    expect(spreadOf([{ x: 0, y: 0 }])).toBeUndefined();
  });

  it('zooms in proportion of the spread of the fingers, within the limits', () => {
    expect(pinchZoom(1, 100, 150)).toBe(1.5);
    expect(pinchZoom(0.6, 100, 50)).toBe(0.3);
    expect(pinchZoom(1, 100, 10)).toBe(PINCH_MIN);
    expect(pinchZoom(2, 100, 400)).toBe(MAX_ZOOM);
    expect(pinchZoom(1, 0, 400)).toBe(1);
  });

  it('scrolls so the point under the fingers stays under them', () => {
    // A point 100 px into the page at 100 %, under the fingers at x 150 when the page started
    // at 50: at 200 %, with the page still at 50, it is at 250, so the view moves by 100.
    expect(scrollToKeep({ x: 100, y: 40 }, { x: 150, y: 90 }, { x: 50, y: 50 }, 2)).toEqual({
      x: 100,
      y: 40,
    });
  });

  it('tells a tap from a pan by how far the finger went', () => {
    expect(travelled({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(false);
    expect(travelled({ x: 0, y: 0 }, { x: TAP_SLOP + 1, y: 0 })).toBe(true);
  });
});
