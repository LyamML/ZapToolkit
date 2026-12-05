import { JSON_LIMITS } from '../../engines/json/JsonLimits';
import type { PageFailure } from './messages';

/** The byte order mark some editors put at the start of a UTF-8 file. */
const BOM = 0xfeff;

export type ReadResult = { readonly text: string } | { readonly failure: PageFailure };

/**
 * Reads a dropped or opened file as UTF-8 text (spec E4, E6). The size is checked before
 * anything is read; a file that is not UTF-8, or holds a null character, is refused.
 */
export async function readJsonFile(
  file: Blob,
  which: 'document' | 'schema' = 'document',
): Promise<ReadResult> {
  if (file.size > JSON_LIMITS.maxBytes) {
    return { failure: { code: 'too-large', bytes: file.size, which } };
  }
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
  } catch {
    return { failure: { code: 'not-text' } };
  }
  if (text.includes('\u0000')) {
    return { failure: { code: 'not-text' } };
  }
  return { text: text.charCodeAt(0) === BOM ? text.slice(1) : text };
}
