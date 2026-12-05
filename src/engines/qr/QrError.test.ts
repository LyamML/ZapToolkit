import { ZapError } from '../shared/ZapError';
import { QrError } from './QrError';

describe('QrError', () => {
  it('is a ZapError with a stable code', () => {
    const error = new QrError('content-empty', 'Nothing to encode');

    expect(error).toBeInstanceOf(ZapError);
    expect(error.code).toBe('content-empty');
    expect(error.name).toBe('QrError');
    expect(error.issues).toEqual([]);
    expect(error.fileName).toBeUndefined();
  });

  it('carries the field issues of invalid content', () => {
    const issues = [{ field: 'ssid', code: 'required' } as const];

    expect(new QrError('invalid-content', 'Bad fields', { issues }).issues).toEqual(issues);
  });

  it('carries the numbers of content that is too long', () => {
    const error = new QrError('content-too-long', 'Too long', { bytes: 2410, maxBytes: 2331 });

    expect(error.bytes).toBe(2410);
    expect(error.maxBytes).toBe(2331);
  });

  it('keeps the file name and the original cause', () => {
    const cause = new Error('low level');
    const error = new QrError('image-too-large', 'Too big', { fileName: 'photo.jpg', cause });

    expect(error.fileName).toBe('photo.jpg');
    expect(error.cause).toBe(cause);
  });
});
