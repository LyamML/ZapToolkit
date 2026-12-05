import { ImageScale } from './ImageScale';

describe('ImageScale.fit', () => {
  it('brings the longer side down to the limit, keeping the proportions', () => {
    expect(ImageScale.fit({ width: 4096, height: 3072 }, 2048)).toEqual({
      width: 2048,
      height: 1536,
      scale: 0.5,
    });
  });

  it('works on portrait images too', () => {
    expect(ImageScale.fit({ width: 1000, height: 4000 }, 2000)).toMatchObject({
      width: 500,
      height: 2000,
    });
  });

  it('never enlarges a small image', () => {
    expect(ImageScale.fit({ width: 300, height: 200 }, 2048)).toEqual({
      width: 300,
      height: 200,
      scale: 1,
    });
  });

  it('keeps at least one pixel on each side', () => {
    expect(ImageScale.fit({ width: 10_000, height: 1 }, 100)).toMatchObject({ height: 1 });
  });
});
