import {
  colourOfHex,
  hexColour,
  millimetres,
  moveRect,
  rectBetween,
  screenBox,
  svgMatrix,
  toPdf,
  toScreen,
  viewTransformOf,
  type ViewTransform,
} from './geometry';

/** pdf.js at scale 2 on an A4 page: y goes down on screen. */
const A4: ViewTransform = [2, 0, 0, -2, 0, 1684];
/** The same page turned a quarter. */
const TURNED: ViewTransform = [0, 2, 2, 0, 0, 0];

describe('page geometry', () => {
  it('maps PDF points to the screen and back', () => {
    expect(toScreen(A4, { x: 10, y: 842 })).toEqual({ x: 20, y: 0 });
    expect(toPdf(A4, { x: 20, y: 0 })).toEqual({ x: 10, y: 842 });
    expect(toPdf(TURNED, toScreen(TURNED, { x: 3, y: 7 }))).toEqual({ x: 3, y: 7 });
  });

  it('gives the screen box of a rectangle, on a turned page too', () => {
    expect(screenBox(A4, { x0: 0, y0: 832, x1: 50, y1: 842 })).toEqual({
      left: 0,
      top: 0,
      width: 100,
      height: 20,
    });
    expect(screenBox(TURNED, { x0: 0, y0: 0, x1: 50, y1: 10 })).toEqual({
      left: 0,
      top: 0,
      width: 20,
      height: 100,
    });
  });

  it('builds and moves rectangles', () => {
    expect(rectBetween({ x: 5, y: 1 }, { x: 2, y: 9 })).toEqual({ x0: 2, y0: 1, x1: 5, y1: 9 });
    expect(moveRect({ x0: 0, y0: 0, x1: 1, y1: 1 }, 2, -1)).toEqual({
      x0: 2,
      y0: -1,
      x1: 3,
      y1: 0,
    });
    expect(svgMatrix(A4)).toBe('matrix(2 0 0 -2 0 1684)');
  });

  it('writes colours and lengths', () => {
    expect(hexColour([1, 0.5, 0])).toBe('#ff8000');
    expect(hexColour([2, -1, 0])).toBe('#ff0000');
    expect(colourOfHex('#1C1A14')).toEqual([28 / 255, 26 / 255, 20 / 255]);
    expect(colourOfHex('nope')).toEqual([0, 0, 0]);
    expect(millimetres(595)).toBe(210);
  });

  it('reads the matrix of a viewport, the identity when malformed', () => {
    expect(viewTransformOf([2, 0, 0, -2, 0, 800])).toEqual([2, 0, 0, -2, 0, 800]);
    expect(viewTransformOf([1, 2])).toEqual([1, 0, 0, 1, 0, 0]);
    expect(viewTransformOf([1, 0, 0, 1, Number.NaN, 0])).toEqual([1, 0, 0, 1, 0, 0]);
  });
});
