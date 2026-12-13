import type { EncodingEngine } from './EncodingEngine';
import {
  DEFAULT_OPTIONS,
  type CodecId,
  type CodecOptionsById,
  type Direction,
} from './EncodingTypes';

/** An accent on two bytes, `€` and `✓` on three (spec 2.5): the same in English and French. */
const TEXT = 'Café crème à 2 € ✓';
const URL = 'https://lyamml.fr/?q=café crème&page=2';
const HTML = '<p class="note">Café & crème</p>';

/**
 * The example of each coding (spec 2.5): a text to encode, or its encoding to decode. The page
 * opens on it already computed, and replaces it when the format changes while it is untouched.
 */
export const EncodingExamples = {
  plain(codec: CodecId): string {
    if (codec === 'url') return URL;
    if (codec === 'html') return HTML;
    return TEXT;
  },

  /** The example of a direction: the plain text, or its encoding with the options given. */
  for<C extends CodecId>(
    engine: EncodingEngine,
    codec: C,
    direction: Direction,
    options: CodecOptionsById[C] = DEFAULT_OPTIONS[codec],
  ): string {
    const plain = EncodingExamples.plain(codec);
    if (direction === 'encode' || codec === 'rot13') return plain;
    const result = engine.run({
      codec,
      direction: 'encode',
      input: { kind: 'text', text: plain },
      options: { ...options, dataUri: false },
      target: 'text',
    });
    return result.kind === 'text' ? result.text : plain;
  },
};
