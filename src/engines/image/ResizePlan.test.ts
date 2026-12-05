import { ResizePlan } from './ResizePlan';

const photo = { width: 4032, height: 3024 };
const raster = { enlarge: false, maxSide: 8192, maxPixels: 50_000_000 };
const vector = { enlarge: true, maxSide: 8192, maxPixels: 50_000_000 };
const whole = { x: 0, y: 0, width: 4032, height: 3024 };

describe('ResizePlan.plan', () => {
  it('keeps the original size', () => {
    expect(ResizePlan.plan(photo, { kind: 'original' }, raster)).toEqual({
      width: 4032,
      height: 3024,
      crop: whole,
    });
  });

  it('brings the longest side down to 1 920 px', () => {
    expect(ResizePlan.plan(photo, { kind: 'longest', side: 1920 }, raster)).toMatchObject({
      width: 1920,
      height: 1440,
    });
    expect(
      ResizePlan.plan({ width: 2480, height: 3508 }, { kind: 'longest', side: 1920 }, raster),
    ).toMatchObject({ width: 1357, height: 1920 });
  });

  it('never enlarges a raster image (A5)', () => {
    expect(
      ResizePlan.plan({ width: 800, height: 600 }, { kind: 'longest', side: 1920 }, raster),
    ).toMatchObject({ width: 800, height: 600 });
    expect(ResizePlan.plan(photo, { kind: 'percent', percent: 150 }, raster)).toMatchObject({
      width: 4032,
      height: 3024,
    });
  });

  it('enlarges a vector drawing, up to 8 192 px (A6)', () => {
    const logo = { width: 64, height: 32 };

    expect(ResizePlan.plan(logo, { kind: 'longest', side: 1920 }, vector)).toMatchObject({
      width: 1920,
      height: 960,
    });
    expect(ResizePlan.plan(logo, { kind: 'percent', percent: 100_000 }, vector)).toMatchObject({
      width: 8192,
      height: 4096,
    });
  });

  it('keeps an enlarged drawing under 50 Mpx, not only under 8 192 px a side', () => {
    const square = { width: 100, height: 100 };

    const plan = ResizePlan.plan(square, { kind: 'percent', percent: 100_000 }, vector);

    expect(plan.width * plan.height).toBeLessThanOrEqual(50_000_000);
    expect(plan).toMatchObject({ width: 7071, height: 7071 });
  });

  it('scales by a percentage, with at least 1 px a side', () => {
    expect(ResizePlan.plan(photo, { kind: 'percent', percent: 50 }, raster)).toMatchObject({
      width: 2016,
      height: 1512,
    });
    expect(
      ResizePlan.plan({ width: 3, height: 1 }, { kind: 'percent', percent: 1 }, raster),
    ).toMatchObject({ width: 1, height: 1 });
  });

  it('fits inside an exact size when the proportions are kept', () => {
    expect(
      ResizePlan.plan(photo, { kind: 'exact', width: 1600, height: 1600, keepRatio: true }, raster),
    ).toEqual({ width: 1600, height: 1200, crop: whole });
  });

  it('crops in the middle, never stretching, when the proportions are not kept', () => {
    const plan = ResizePlan.plan(
      photo,
      { kind: 'exact', width: 1000, height: 1000, keepRatio: false },
      raster,
    );

    expect(plan).toEqual({
      width: 1000,
      height: 1000,
      crop: { x: 504, y: 0, width: 3024, height: 3024 },
    });
  });

  it('shrinks an exact crop bigger than the image instead of enlarging it', () => {
    const plan = ResizePlan.plan(
      { width: 400, height: 300 },
      { kind: 'exact', width: 1200, height: 600, keepRatio: false },
      raster,
    );

    expect(plan).toEqual({
      width: 400,
      height: 200,
      crop: { x: 0, y: 50, width: 400, height: 200 },
    });
  });

  it('draws an exact crop of a vector drawing at the size asked', () => {
    expect(
      ResizePlan.plan(
        { width: 100, height: 100 },
        { kind: 'exact', width: 400, height: 200, keepRatio: false },
        vector,
      ),
    ).toMatchObject({ width: 400, height: 200, crop: { x: 0, y: 25, width: 100, height: 50 } });
  });
});

describe('ResizePlan.changesSize', () => {
  it('tells a resized or cropped plan from the original', () => {
    const same = ResizePlan.plan(photo, { kind: 'original' }, raster);
    const smaller = ResizePlan.plan(photo, { kind: 'longest', side: 800 }, raster);
    const cropped = { ...same, crop: { x: 1, y: 0, width: 4031, height: 3024 } };

    expect(ResizePlan.changesSize(photo, same)).toBe(false);
    expect(ResizePlan.changesSize(photo, smaller)).toBe(true);
    expect(ResizePlan.changesSize(photo, cropped)).toBe(true);
  });
});

describe('ResizePlan.steps', () => {
  it('halves a large reduction before the last step', () => {
    expect(ResizePlan.steps({ width: 4000, height: 3000 }, { width: 900, height: 675 })).toEqual([
      { width: 2000, height: 1500 },
      { width: 1000, height: 750 },
      { width: 900, height: 675 },
    ]);
  });

  it('goes straight to a size less than half smaller, or to an exact half', () => {
    expect(ResizePlan.steps({ width: 1000, height: 800 }, { width: 700, height: 560 })).toEqual([
      { width: 700, height: 560 },
    ]);
    expect(ResizePlan.steps({ width: 1000, height: 800 }, { width: 500, height: 400 })).toEqual([
      { width: 500, height: 400 },
    ]);
  });
});
