import { InvalidRangeError } from '../../engines/pdf/PageRangeParser';
import { PdfError, type PdfErrorCode } from '../../engines/pdf/PdfError';
import { PdfLimits } from '../../engines/pdf/PdfLimits';
import { LOCALES } from '../../app/i18n/Locale';
import { messageFor } from './messages';

const limits = PdfLimits.standard();
const NBSP = String.fromCharCode(0xa0);
const NARROW_NBSP = String.fromCharCode(0x202f);

describe('messageFor', () => {
  it('names the file between the quotation marks of each language', () => {
    const error = new PdfError('not-a-pdf', 'x', { fileName: 'photo.pdf' });

    expect(messageFor(error, limits, 'en')).toBe('“photo.pdf” is not a PDF.');
    expect(messageFor(error, limits, 'fr')).toBe(`«${NBSP}photo.pdf${NBSP}» n’est pas un PDF.`);
  });

  it('gives the limit in the numbers of each language', () => {
    const error = new PdfError('too-many-pages', 'x', { fileName: 'a.pdf' });

    expect(messageFor(error, limits, 'en')).toContain('1,000 pages in all');
    expect(messageFor(error, limits, 'fr')).toContain(`1${NARROW_NBSP}000 pages au total`);
  });

  it('speaks of the new PDF when a change, not a file, goes over the page limit', () => {
    const error = new PdfError('too-many-pages', 'x');

    expect(messageFor(error, limits, 'en')).toBe('The new PDF cannot have more than 1,000 pages.');
    expect(messageFor(error, limits, 'fr')).toBe(
      `Le nouveau PDF ne peut pas dépasser 1${NARROW_NBSP}000 pages.`,
    );
  });

  it('has a sentence for every error code, in every language', () => {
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

    for (const locale of LOCALES) {
      for (const code of codes) {
        expect(messageFor(new PdfError(code, 'x'), limits, locale), code).toMatch(/\.$/);
      }
    }
  });

  it('explains why a page range is invalid', () => {
    expect(messageFor(new InvalidRangeError('out-of-bounds', '40', 12), limits, 'en')).toBe(
      '“40”: the document only has 12 pages.',
    );
    expect(messageFor(new InvalidRangeError('out-of-bounds', '40', 12), limits, 'fr')).toBe(
      `«${NBSP}40${NBSP}» : le document n’a que 12 pages.`,
    );
    expect(messageFor(new InvalidRangeError('empty', '', 12), limits, 'en')).toMatch(
      /at least one page/,
    );
    expect(messageFor(new InvalidRangeError('empty', '', 12), limits, 'fr')).toMatch(
      /au moins une page/,
    );
    expect(messageFor(new InvalidRangeError('syntax', 'abc', 12), limits, 'en')).toMatch(/abc/);
    expect(messageFor(new InvalidRangeError('zero', '0', 12), limits, 'en')).toMatch(/start at 1/);
    expect(messageFor(new InvalidRangeError('reversed', '5-2', 12), limits, 'fr')).toMatch(
      /précéder/,
    );
  });

  it('stays vague about unexpected errors', () => {
    expect(messageFor(new Error('stack trace'), limits, 'en')).not.toMatch(/stack/);
    expect(messageFor(new Error('stack trace'), limits, 'fr')).not.toMatch(/stack/);
  });
});
