import { ImageError, type ImageErrorCode } from '../../engines/image/ImageError';
import { errorMessage, refusalSentence } from './messages';

const error = (code: ImageErrorCode, options = {}) =>
  new ImageError(code, 'x', { fileName: 'plage.jpg', ...options });

describe('errorMessage', () => {
  it('names the file, in the quotes of each language (E1 to E3)', () => {
    expect(errorMessage('fr', error('too-heavy'))).toBe('«\u00a0plage.jpg\u00a0» dépasse 50 Mo.');
    expect(errorMessage('en', error('too-many-pixels'))).toBe('"plage.jpg" is over 50 megapixels.');
  });

  it('refuses HEIC as the mockup says (E1, E11)', () => {
    expect(errorMessage('fr', error('heic'))).toBe('Format non pris en charge (HEIC)');
  });

  it('gives the whole E1 sentence, with the name, for HEIC on the empty screen', () => {
    expect(refusalSentence('fr', error('heic', { fileName: 'IMG_2041.heic' }))).toBe(
      '«\u00a0IMG_2041.heic\u00a0» n’est pas une image JPEG, PNG, WebP, AVIF, GIF, BMP ou SVG.',
    );
    expect(refusalSentence('en', error('too-heavy'))).toBe('"plage.jpg" is over 50 MB.');
  });

  it('names the encoder that could not load (E14)', () => {
    expect(errorMessage('fr', error('encoder-unavailable', { format: 'avif' }))).toBe(
      'Impossible de préparer l’encodeur AVIF.',
    );
    expect(errorMessage('en', error('encoder-unavailable'))).toBe(
      'The encoder could not be prepared.',
    );
  });

  it('has a sentence for every code, in both languages', () => {
    const codes: ImageErrorCode[] = [
      'not-an-image',
      'heic',
      'too-heavy',
      'too-many-pixels',
      'unreadable',
      'encode-failed',
      'timeout',
      'svg-unreadable',
      'cancelled',
      'zip-failed',
      'encoder-unavailable',
    ];
    for (const code of codes) {
      expect(errorMessage('en', error(code)).length).toBeGreaterThan(5);
      expect(errorMessage('fr', error(code)).length).toBeGreaterThan(5);
    }
  });
});
