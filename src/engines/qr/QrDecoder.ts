import type { RgbaImage } from './RgbaImage';

/**
 * Finds the QR codes in an image and gives their texts, in reading order (top to bottom,
 * then left to right), each distinct text once; an empty list when there is none.
 *
 * Used both to read an image and to check that a created code reads back. Implemented by
 * the library adapter (inside the worker) and, on the page side, by the worker client.
 */
export interface QrDecoder {
  decode(image: RgbaImage): Promise<string[]>;
}
