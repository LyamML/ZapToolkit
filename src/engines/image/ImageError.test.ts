import { ZapError } from '../shared/ZapError';
import { ImageError } from './ImageError';

describe('ImageError', () => {
  it('is a ZapError carrying a stable code for the interface', () => {
    const error = new ImageError('too-heavy', 'Over 50 MB', { fileName: 'photo.jpg' });

    expect(error).toBeInstanceOf(ZapError);
    expect(error.name).toBe('ImageError');
    expect(error.code).toBe('too-heavy');
    expect(error.fileName).toBe('photo.jpg');
  });

  it('keeps the format an encoder was for, and the cause', () => {
    const cause = new Error('fetch failed');
    const error = new ImageError('encoder-unavailable', 'No AVIF', { format: 'avif', cause });

    expect(error.format).toBe('avif');
    expect(error.cause).toBe(cause);
    expect(error.fileName).toBeUndefined();
  });

  it('names a file afterwards, keeping everything else', () => {
    const error = new ImageError('unreadable', 'Broken', { format: 'webp' }).named('a.webp');

    expect(error.fileName).toBe('a.webp');
    expect(error.code).toBe('unreadable');
    expect(error.format).toBe('webp');
  });
});
