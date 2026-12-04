import { InvalidRangeError } from '../../engines/pdf/PageRangeParser';
import { PdfError, type PdfErrorCode } from '../../engines/pdf/PdfError';
import { PdfLimits } from '../../engines/pdf/PdfLimits';
import { messageFor } from './messages';

const limits = PdfLimits.standard();
const NBSP = String.fromCharCode(0xa0);
const NARROW_NBSP = String.fromCharCode(0x202f);

describe('messageFor', () => {
  it('names the file between French quotation marks', () => {
    const error = new PdfError('not-a-pdf', 'x', { fileName: 'photo.pdf' });

    expect(messageFor(error, limits)).toBe(`«${NBSP}photo.pdf${NBSP}» n'est pas un PDF.`);
  });

  it('gives the limit in plain French numbers', () => {
    const error = new PdfError('too-many-pages', 'x', { fileName: 'a.pdf' });

    expect(messageFor(error, limits)).toContain(`1${NARROW_NBSP}000 pages au total`);
  });

  it('has a sentence for every error code', () => {
    const codes: PdfErrorCode[] = [
      'not-a-pdf',
      'file-too-large',
      'encrypted',
      'unreadable',
      'too-many-files',
      'total-too-large',
      'too-many-pages',
      'invalid-range',
      'empty-sequence',
      'write-failed',
    ];

    for (const code of codes) {
      expect(messageFor(new PdfError(code, 'x'), limits)).toMatch(/\.$/);
    }
  });

  it('explains why a page range is invalid', () => {
    expect(messageFor(new InvalidRangeError('out-of-bounds', '40', 12), limits)).toBe(
      `«${NBSP}40${NBSP}» : le document n'a que 12 pages.`,
    );
    expect(messageFor(new InvalidRangeError('empty', '', 12), limits)).toMatch(/au moins une page/);
    expect(messageFor(new InvalidRangeError('syntax', 'abc', 12), limits)).toMatch(/abc/);
    expect(messageFor(new InvalidRangeError('zero', '0', 12), limits)).toMatch(/commencent à 1/);
    expect(messageFor(new InvalidRangeError('reversed', '5-2', 12), limits)).toMatch(/précéder/);
  });

  it('stays vague about unexpected errors', () => {
    expect(messageFor(new Error('stack trace'), limits)).not.toMatch(/stack/);
  });
});
