import { PdfError } from './PdfError';

const MB = 1024 * 1024;

export interface PdfLimitValues {
  readonly maxFileBytes: number;
  readonly maxTotalBytes: number;
  readonly maxFiles: number;
  readonly maxTotalPages: number;
}

/** What is already loaded in the organiser. */
export interface PdfTotals {
  readonly files: number;
  readonly bytes: number;
  readonly pages: number;
}

/** The file being added; its page count is only known once it has been read. */
export interface PdfAddition {
  readonly bytes: number;
  readonly pages?: number;
}

/**
 * Size limits, checked before a file is read so a huge file cannot freeze the tab.
 * The standard values come from decision D-029.
 */
export class PdfLimits implements PdfLimitValues {
  readonly maxFileBytes: number;
  readonly maxTotalBytes: number;
  readonly maxFiles: number;
  readonly maxTotalPages: number;

  constructor(values: PdfLimitValues) {
    for (const [name, value] of Object.entries(values)) {
      if (!Number.isInteger(value) || value < 1) {
        throw new RangeError(`Limit ${name} must be a whole number ≥ 1, got ${String(value)}`);
      }
    }
    ({
      maxFileBytes: this.maxFileBytes,
      maxTotalBytes: this.maxTotalBytes,
      maxFiles: this.maxFiles,
      maxTotalPages: this.maxTotalPages,
    } = values);
  }

  static standard(): PdfLimits {
    return new PdfLimits({
      maxFileBytes: 100 * MB,
      maxTotalBytes: 250 * MB,
      maxFiles: 30,
      maxTotalPages: 1000,
    });
  }

  assertFileSize(bytes: number, fileName?: string): void {
    if (bytes > this.maxFileBytes) {
      throw this.error(
        'file-too-large',
        `File is over ${String(this.maxFileBytes)} bytes`,
        fileName,
      );
    }
  }

  assertCanAdd(current: PdfTotals, addition: PdfAddition, fileName?: string): void {
    if (current.files + 1 > this.maxFiles) {
      throw this.error('too-many-files', `More than ${String(this.maxFiles)} files`, fileName);
    }
    if (current.bytes + addition.bytes > this.maxTotalBytes) {
      throw this.error('total-too-large', `Over ${String(this.maxTotalBytes)} bytes`, fileName);
    }
    if (current.pages + (addition.pages ?? 0) > this.maxTotalPages) {
      throw this.error('too-many-pages', `More than ${String(this.maxTotalPages)} pages`, fileName);
    }
  }

  /** The new PDF itself: copies and blank pages count too, not only the pages of the files. */
  assertSequenceLength(pages: number): void {
    if (pages > this.maxTotalPages) {
      throw this.error(
        'too-many-pages',
        `More than ${String(this.maxTotalPages)} pages`,
        undefined,
      );
    }
  }

  private error(
    code: 'file-too-large' | 'too-many-files' | 'total-too-large' | 'too-many-pages',
    message: string,
    fileName: string | undefined,
  ): PdfError {
    return new PdfError(code, message, fileName === undefined ? {} : { fileName });
  }
}
