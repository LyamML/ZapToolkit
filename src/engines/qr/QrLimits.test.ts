import { QrError } from './QrError';
import { QrLimits } from './QrLimits';

const MB = 1024 * 1024;
const limits = QrLimits.standard();

function codeOf(action: () => void): string | undefined {
  try {
    action();
  } catch (error) {
    if (error instanceof QrError) {
      return error.code;
    }
    throw error;
  }
  return undefined;
}

describe('QrLimits', () => {
  it('uses the limits of D-043', () => {
    expect(limits).toMatchObject({
      maxImageBytes: 20 * MB,
      maxImagePixels: 50_000_000,
      maxLogoBytes: 2 * MB,
      maxLogoSide: 4096,
      minPngSide: 128,
      maxPngSide: 4096,
      maxInputChars: 4000,
      decodeTimeoutMs: 10_000,
    });
  });

  it('accepts an image at the size limit and refuses one byte more', () => {
    const size = { width: 10, height: 10 };

    expect(
      codeOf(() => {
        limits.assertImage(20 * MB, size);
      }),
    ).toBeUndefined();
    expect(
      codeOf(() => {
        limits.assertImage(20 * MB + 1, size);
      }),
    ).toBe('image-too-large');
  });

  it('refuses an image over 50 megapixels before it is decoded', () => {
    expect(
      codeOf(() => {
        limits.assertImage(1, { width: 10_000, height: 5000 });
      }),
    ).toBeUndefined();
    expect(
      codeOf(() => {
        limits.assertImage(1, { width: 10_000, height: 5001 });
      }),
    ).toBe('image-too-many-pixels');
  });

  it('names the file in the error', () => {
    expect(() => {
      limits.assertImage(20 * MB + 1, { width: 1, height: 1 }, 'photo.jpg');
    }).toThrow(expect.objectContaining({ fileName: 'photo.jpg' }) as Error);
  });

  it('refuses a logo over 2 MB or wider than 4 096 px', () => {
    const size = { width: 4096, height: 4096 };

    expect(
      codeOf(() => {
        limits.assertLogo(2 * MB, size);
      }),
    ).toBeUndefined();
    expect(
      codeOf(() => {
        limits.assertLogo(2 * MB + 1, size);
      }),
    ).toBe('logo-too-large');
    expect(
      codeOf(() => {
        limits.assertLogo(1, { width: 4097, height: 10 });
      }),
    ).toBe('logo-too-many-pixels');
    expect(
      codeOf(() => {
        limits.assertLogo(1, { width: 10, height: 4097 }, 'logo.png');
      }),
    ).toBe('logo-too-many-pixels');
  });

  it('accepts PNG sides from 128 to 4 096 whole pixels', () => {
    expect(limits.isValidPngSide(128)).toBe(true);
    expect(limits.isValidPngSide(4096)).toBe(true);
    expect(limits.isValidPngSide(127)).toBe(false);
    expect(limits.isValidPngSide(4097)).toBe(false);
    expect(limits.isValidPngSide(500.5)).toBe(false);
  });

  it('rejects limits that are not positive whole numbers', () => {
    const values = {
      maxImageBytes: 0,
      maxImagePixels: 1,
      maxLogoBytes: 1,
      maxLogoSide: 1,
      minPngSide: 1,
      maxPngSide: 1,
      maxInputChars: 1,
      decodeTimeoutMs: 1,
    };

    expect(() => new QrLimits(values)).toThrow(RangeError);
  });
});
