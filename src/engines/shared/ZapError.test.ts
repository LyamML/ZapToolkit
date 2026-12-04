import { ZapError } from './ZapError';

class InvalidInputError extends ZapError {}

describe('ZapError', () => {
  it('keeps the message and an error code for the UI', () => {
    const error = new ZapError('File is too large', 'file-too-large');

    expect(error.message).toBe('File is too large');
    expect(error.code).toBe('file-too-large');
  });

  it('is a real Error, so it can be thrown and caught normally', () => {
    expect(() => {
      throw new ZapError('Boom', 'unknown');
    }).toThrow(Error);
  });

  it('names subclasses after their own class', () => {
    const error = new InvalidInputError('Not a PDF', 'invalid-input');

    expect(error).toBeInstanceOf(ZapError);
    expect(error.name).toBe('InvalidInputError');
  });

  it('keeps the original error as its cause', () => {
    const original = new TypeError('decode failed');
    const error = new ZapError('Could not read the image', 'unreadable-file', { cause: original });

    expect(error.cause).toBe(original);
  });
});
