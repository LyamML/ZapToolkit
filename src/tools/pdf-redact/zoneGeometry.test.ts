import type { Rect } from '../../engines/pdf/content/Geometry';
import {
  centredZone,
  clampTo,
  dragCorner,
  growWithin,
  isZone,
  MIN_ZONE,
  moveWithin,
  rectBetween,
  wholePage,
} from './zoneGeometry';

const PAGE: Rect = { x0: 0, y0: 0, x1: 400, y1: 600 };
const ZONE: Rect = { x0: 100, y0: 200, x1: 180, y1: 220 };

describe('zoneGeometry', () => {
  it('makes a rectangle from two points in any order', () => {
    expect(rectBetween({ x: 50, y: 10 }, { x: 20, y: 40 })).toEqual({
      x0: 20,
      y0: 10,
      x1: 50,
      y1: 40,
    });
  });

  it('keeps a rectangle inside the page', () => {
    expect(clampTo({ x0: -10, y0: -5, x1: 500, y1: 700 }, PAGE)).toEqual(PAGE);
  });

  it('tells a zone from a click', () => {
    expect(isZone({ x0: 0, y0: 0, x1: MIN_ZONE, y1: MIN_ZONE })).toBe(true);
    expect(isZone({ x0: 0, y0: 0, x1: MIN_ZONE - 1, y1: 30 })).toBe(false);
  });

  it('moves a zone and stops it at the edge without shrinking it', () => {
    expect(moveWithin(ZONE, 10, -5, PAGE)).toEqual({ x0: 110, y0: 195, x1: 190, y1: 215 });
    expect(moveWithin(ZONE, 1000, 1000, PAGE)).toEqual({ x0: 320, y0: 580, x1: 400, y1: 600 });
    expect(moveWithin(ZONE, -1000, -1000, PAGE)).toEqual({ x0: 0, y0: 0, x1: 80, y1: 20 });
  });

  it('grows a zone by its right and top edges, never below the minimum', () => {
    expect(growWithin(ZONE, 20, 10, PAGE)).toEqual({ x0: 100, y0: 200, x1: 200, y1: 230 });
    expect(growWithin(ZONE, -500, -500, PAGE)).toEqual({
      x0: 100,
      y0: 200,
      x1: 100 + MIN_ZONE,
      y1: 200 + MIN_ZONE,
    });
    expect(growWithin(ZONE, 1000, 1000, PAGE)).toMatchObject({ x1: 400, y1: 600 });
  });

  it('drags a corner while the opposite one stays', () => {
    expect(dragCorner(ZONE, 'se', { x: 200, y: 190 }, PAGE)).toEqual({
      x0: 100,
      y0: 190,
      x1: 200,
      y1: 220,
    });
    expect(dragCorner(ZONE, 'nw', { x: 90, y: 250 }, PAGE)).toEqual({
      x0: 90,
      y0: 200,
      x1: 180,
      y1: 250,
    });
    // A corner dragged past the opposite one turns the zone over rather than flipping it empty.
    expect(dragCorner(ZONE, 'ne', { x: 50, y: 150 }, PAGE)).toEqual({
      x0: 50,
      y0: 150,
      x1: 100,
      y1: 200,
    });
    expect(dragCorner(ZONE, 'sw', { x: -50, y: 900 }, PAGE)).toEqual({
      x0: 0,
      y0: 220,
      x1: 180,
      y1: 600,
    });
  });

  it('covers a whole page (A5) and centres a keyboard zone', () => {
    expect(wholePage(PAGE)).toEqual(PAGE);
    expect(wholePage(PAGE)).not.toBe(PAGE);
    expect(centredZone(PAGE)).toEqual({ x0: 140, y0: 291, x1: 260, y1: 309 });
    expect(centredZone({ x0: 0, y0: 0, x1: 50, y1: 10 })).toEqual({ x0: 0, y0: 0, x1: 50, y1: 10 });
  });
});
