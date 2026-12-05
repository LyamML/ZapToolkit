import { PdfError } from './PdfError';
import { PdfLimits } from './PdfLimits';

const MB = 1024 * 1024;
const limits = PdfLimits.standard();
const empty = { files: 0, bytes: 0, pages: 0 };

function codeOf(action: () => void): string | undefined {
  try {
    action();
  } catch (error) {
    if (error instanceof PdfError) {
      return error.code;
    }
    throw error;
  }
  return undefined;
}

describe('PdfLimits', () => {
  it('uses the limits of D-029', () => {
    expect(limits.maxFileBytes).toBe(100 * MB);
    expect(limits.maxTotalBytes).toBe(250 * MB);
    expect(limits.maxFiles).toBe(30);
    expect(limits.maxTotalPages).toBe(1000);
  });

  it('accepts a file exactly at the size limit and refuses one byte more', () => {
    expect(
      codeOf(() => {
        limits.assertFileSize(100 * MB);
      }),
    ).toBeUndefined();
    expect(
      codeOf(() => {
        limits.assertFileSize(100 * MB + 1);
      }),
    ).toBe('file-too-large');
  });

  it('refuses a file beyond the number of files', () => {
    expect(
      codeOf(() => {
        limits.assertCanAdd({ ...empty, files: 29 }, { bytes: 1 });
      }),
    ).toBeUndefined();
    expect(
      codeOf(() => {
        limits.assertCanAdd({ ...empty, files: 30 }, { bytes: 1 });
      }),
    ).toBe('too-many-files');
  });

  it('refuses a file that pushes the total size over the limit', () => {
    const current = { ...empty, files: 3, bytes: 200 * MB };

    expect(
      codeOf(() => {
        limits.assertCanAdd(current, { bytes: 50 * MB });
      }),
    ).toBeUndefined();
    expect(
      codeOf(() => {
        limits.assertCanAdd(current, { bytes: 50 * MB + 1 });
      }),
    ).toBe('total-too-large');
  });

  it('refuses pages beyond the total page count', () => {
    const current = { ...empty, files: 1, pages: 990 };

    expect(
      codeOf(() => {
        limits.assertCanAdd(current, { bytes: 1, pages: 10 });
      }),
    ).toBeUndefined();
    expect(
      codeOf(() => {
        limits.assertCanAdd(current, { bytes: 1, pages: 11 });
      }),
    ).toBe('too-many-pages');
  });

  it('caps the length of the new PDF, copies and blank pages included (D-029)', () => {
    const limits = PdfLimits.standard();

    expect(
      codeOf(() => {
        limits.assertSequenceLength(1000);
      }),
    ).toBeUndefined();
    expect(
      codeOf(() => {
        limits.assertSequenceLength(1001);
      }),
    ).toBe('too-many-pages');
  });

  it('can be built with custom limits', () => {
    const small = new PdfLimits({
      maxFileBytes: 10,
      maxTotalBytes: 20,
      maxFiles: 2,
      maxTotalPages: 5,
    });

    expect(
      codeOf(() => {
        small.assertFileSize(11);
      }),
    ).toBe('file-too-large');
  });

  it('rejects limits that are not positive', () => {
    expect(
      () => new PdfLimits({ maxFileBytes: 0, maxTotalBytes: 1, maxFiles: 1, maxTotalPages: 1 }),
    ).toThrow(RangeError);
  });
});
