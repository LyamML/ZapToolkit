import type { Locale } from '../../app/i18n/Locale';
import type { ImageError } from '../../engines/image/ImageError';
import { FORMAT_NAMES, texts } from './texts';

/** The sentence of an image error (spec § 2, E1 to E14), with the file name and the format. */
export function errorMessage(locale: Locale, error: ImageError): string {
  const t = texts[locale];
  if (error.code === 'encoder-unavailable' && error.format !== undefined) {
    return t.encoderUnavailable(FORMAT_NAMES[error.format]);
  }
  return t.errors[error.code](error.fileName ?? '');
}

/**
 * The sentence of a file refused on the empty screen: a whole sentence with its name (spec E1),
 * where a line of the list says only "Format not supported (HEIC)".
 */
export function refusalSentence(locale: Locale, error: ImageError): string {
  if (error.code === 'heic') {
    return texts[locale].errors['not-an-image'](error.fileName ?? '');
  }
  return errorMessage(locale, error);
}
