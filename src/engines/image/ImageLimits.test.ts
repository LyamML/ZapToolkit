import { ImageError } from './ImageError';
import { ImageLimits } from './ImageLimits';

const MB = 1024 * 1024;

function codeOf(work: () => void): string | undefined {
  try {
    work();
  } catch (error) {
    return error instanceof ImageError ? error.code : 'other';
  }
  return undefined;
}

describe('ImageLimits', () => {
  const limits = ImageLimits.standard();

  it('holds the limits of D-050', () => {
    expect(limits).toMatchObject({
      maxBytes: 50 * MB,
      maxPixels: 50_000_000,
      maxOutputSide: 8192,
      maxSvgBytes: 2 * MB,
      maxFiles: 100,
      maxTotalBytes: 1024 * MB,
      timeoutMs: 30_000,
    });
  });

  it('takes a file of 50 MB exactly, refuses one byte more (E2)', () => {
    expect(
      codeOf(() => {
        limits.assertBytes(50 * MB, 'a.jpg');
      }),
    ).toBeUndefined();
    expect(
      codeOf(() => {
        limits.assertBytes(50 * MB + 1, 'a.jpg');
      }),
    ).toBe('too-heavy');
  });

  it('takes 50 megapixels, refuses one more pixel (E3)', () => {
    expect(
      codeOf(() => {
        limits.assertPixels({ width: 10_000, height: 5000 }, 'a');
      }),
    ).toBeUndefined();
    expect(
      codeOf(() => {
        limits.assertPixels({ width: 50_000_001, height: 1 }, 'a');
      }),
    ).toBe('too-many-pixels');
  });

  it('names the file in the error', () => {
    try {
      limits.assertBytes(Number.MAX_SAFE_INTEGER, 'énorme.png');
    } catch (error) {
      expect((error as ImageError).fileName).toBe('énorme.png');
    }
    expect.assertions(1);
  });

  it('admits 100 images at most, the first ones (E9)', () => {
    expect(
      limits.admit(
        0,
        0,
        Array.from({ length: 101 }, () => 1),
      ),
    ).toEqual({
      accepted: 100,
      leftOut: 1,
    });
    expect(limits.admit(98, 0, [1, 1, 1, 1])).toEqual({ accepted: 2, leftOut: 2 });
  });

  it('admits up to 1 GB in all', () => {
    expect(limits.admit(1, 1000 * MB, [20 * MB, 4 * MB, 1 * MB])).toEqual({
      accepted: 2,
      leftOut: 1,
    });
  });
});
