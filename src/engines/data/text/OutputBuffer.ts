import { utf8Length } from '../../json/JsonParser';
import { DataError } from '../DataError';

/**
 * The text a writer builds, piece by piece, counted in UTF-8 bytes: writing stops as soon as
 * it would pass the limit (spec E13), so an expansion can never build a huge string.
 */
export class OutputBuffer {
  private readonly parts: string[] = [];
  private bytes = 0;

  constructor(private readonly limit: number) {}

  /** @throws DataError `output-too-large` past the limit. */
  push(...texts: string[]): void {
    for (const text of texts) {
      this.bytes += text.length < 128 && isAscii(text) ? text.length : utf8Length(text);
      if (this.bytes > this.limit) {
        throw new DataError('output-too-large', { limit: this.limit });
      }
      this.parts.push(text);
    }
  }

  get size(): number {
    return this.bytes;
  }

  toString(): string {
    return this.parts.join('');
  }
}

function isAscii(text: string): boolean {
  for (let index = 0; index < text.length; index += 1) {
    if (text.charCodeAt(index) > 0x7f) return false;
  }
  return true;
}
