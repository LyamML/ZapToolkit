import { ZapError } from '../shared/ZapError';
import { PdfError } from './PdfError';

describe('PdfError', () => {
  it('is a ZapError with a stable code and the name of the file involved', () => {
    const error = new PdfError('encrypted', 'Encrypted document', { fileName: 'contrat.pdf' });

    expect(error).toBeInstanceOf(ZapError);
    expect(error.code).toBe('encrypted');
    expect(error.fileName).toBe('contrat.pdf');
    expect(error.name).toBe('PdfError');
  });

  it('keeps the original cause', () => {
    const cause = new Error('low level');

    expect(new PdfError('unreadable', 'Cannot parse', { cause }).cause).toBe(cause);
  });

  it('has no file name when none is given', () => {
    expect(new PdfError('empty-sequence', 'Nothing to write').fileName).toBeUndefined();
  });
});
