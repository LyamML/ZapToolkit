import { DataError } from '../DataError';
import { DATA_LIMITS } from '../DataLimits';

/** What the « Encodage » setting offers for a file (spec A5): UTF-8 is tried first. */
export type EncodingChoice = 'auto' | 'utf-8' | 'windows-1252';

/** The encoding a file was read with. */
export type SourceEncoding = 'utf-8' | 'utf-16le' | 'utf-16be' | 'windows-1252';

export interface DecodedText {
  readonly text: string;
  readonly encoding: SourceEncoding;
  /** Not valid UTF-8: read as Windows-1252 (« Ce fichier n'est pas en UTF-8… »). */
  readonly fellBack: boolean;
}

/**
 * The text of a file (spec § 2.8): a UTF-8 BOM removed, UTF-16 recognised by its BOM,
 * otherwise UTF-8 if valid, else Windows-1252 (old Excel files). A file with a null byte
 * and no UTF-16 BOM is not text (E12). Checked against the size limit first.
 * @throws DataError `too-large`, `not-text`.
 */
export function decodeBytes(
  bytes: Uint8Array,
  choice: EncodingChoice,
  maxBytes: number = DATA_LIMITS.maxBytes,
): DecodedText {
  if (bytes.length > maxBytes) {
    throw new DataError('too-large', { bytes: bytes.length, limit: maxBytes });
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return {
      text: new TextDecoder('utf-16le').decode(bytes),
      encoding: 'utf-16le',
      fellBack: false,
    };
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return {
      text: new TextDecoder('utf-16be').decode(bytes),
      encoding: 'utf-16be',
      fellBack: false,
    };
  }
  if (bytes.includes(0)) {
    throw new DataError('not-text');
  }
  if (choice === 'windows-1252') {
    return {
      text: new TextDecoder('windows-1252').decode(bytes),
      encoding: 'windows-1252',
      fellBack: false,
    };
  }
  if (choice === 'utf-8') {
    return { text: new TextDecoder('utf-8').decode(bytes), encoding: 'utf-8', fellBack: false };
  }
  try {
    return {
      text: new TextDecoder('utf-8', { fatal: true }).decode(bytes),
      encoding: 'utf-8',
      fellBack: false,
    };
  } catch {
    return {
      text: new TextDecoder('windows-1252').decode(bytes),
      encoding: 'windows-1252',
      fellBack: true,
    };
  }
}
