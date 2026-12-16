import { placement } from './placement';

const WINDOW = { width: 336, height: 460, viewWidth: 1280 };

describe('placement', () => {
  it('goes under the button, right edges lined up', () => {
    expect(
      placement({ ...WINDOW, viewHeight: 900, anchor: { top: 200, bottom: 248, right: 1180 } }),
    ).toEqual({ top: 256, left: 844 });
  });

  it('goes above the button when there is no room below', () => {
    expect(
      placement({ ...WINDOW, viewHeight: 900, anchor: { top: 700, bottom: 748, right: 1180 } }),
    ).toEqual({ top: 232, left: 844 });
  });

  it('stays whole on screen when it fits on neither side (1280 × 560)', () => {
    const { top } = placement({
      ...WINDOW,
      viewHeight: 560,
      anchor: { top: 200, bottom: 248, right: 1180 },
    });
    expect(top).toBe(92);
    expect(top + WINDOW.height).toBeLessThanOrEqual(560 - 8);
  });

  it('keeps the top edge in view when the window is taller than the screen', () => {
    expect(
      placement({ ...WINDOW, viewHeight: 400, anchor: { top: 200, bottom: 248, right: 1180 } }).top,
    ).toBe(8);
  });

  it('never leaves the screen sideways', () => {
    expect(
      placement({ ...WINDOW, viewHeight: 900, anchor: { top: 0, bottom: 40, right: 100 } }).left,
    ).toBe(8);
    expect(
      placement({ ...WINDOW, viewHeight: 900, anchor: { top: 0, bottom: 40, right: 1400 } }).left,
    ).toBe(1280 - 336 - 8);
  });
});
