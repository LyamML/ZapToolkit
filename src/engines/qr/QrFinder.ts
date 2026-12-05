import type { QrDecoder } from './QrDecoder';
import type { RgbaImage } from './RgbaImage';

/** Axis-aligned box around a code, in pixels of the image it was found in. */
export interface CodeBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** A code found in an image: its text and where it is, to number it on the image (A14). */
export interface FoundQrCode {
  readonly text: string;
  readonly box: CodeBox;
}

/** A decoder that also tells where each code is. */
export interface QrFinder extends QrDecoder {
  /** Codes in reading order, each distinct text once, {@link ReadingOrder.MAX_CODES} at most. */
  find(image: RgbaImage): Promise<FoundQrCode[]>;
}

/** Top to bottom, then left to right; two codes overlapping by half a height share a row. */
function compare(a: FoundQrCode, b: FoundQrCode): number {
  const sameRow = Math.abs(a.box.y - b.box.y) < Math.min(a.box.height, b.box.height) / 2;
  return sameRow ? a.box.x - b.box.x : a.box.y - b.box.y;
}

/** The order in which codes found in one image are listed (spec A14). */
export const ReadingOrder = {
  /** A photo of a wall of codes is not a use case: the list stops there (A14). */
  MAX_CODES: 10,

  /** Sorts in reading order, keeps the first of each text, then caps the list. */
  arrange(found: readonly FoundQrCode[]): FoundQrCode[] {
    const seen = new Set<string>();
    return [...found]
      .sort(compare)
      .filter(({ text }) => {
        if (seen.has(text)) {
          return false;
        }
        seen.add(text);
        return true;
      })
      .slice(0, ReadingOrder.MAX_CODES);
  },
};
