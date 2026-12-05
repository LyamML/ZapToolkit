import { decodeQRBatch } from 'qr/decode.js';
import type { DecodeOpts } from 'qr/decode.js';

import { ReadingOrder, type FoundQrCode, type QrFinder } from './QrFinder';
import type { RgbaImage } from './RgbaImage';

/**
 * Photos and files deserve every retry: the time limit is the worker's (10 s, D-043),
 * which stops the whole search, not the library's frame budget.
 */
const THOROUGH: DecodeOpts = { effort: Infinity, timeLimit: Infinity };

/**
 * {@link QrFinder} on top of the `qr` library (paulmillr, D-043).
 *
 * `decodeQRBatch` finds every code of an image in one pass (checked by the integration
 * tests); their positions, reported through `pointsOnDetect`, give the reading order.
 */
export class QrLibDecoder implements QrFinder {
  constructor(private readonly options: DecodeOpts = THOROUGH) {}

  async decode(image: RgbaImage): Promise<string[]> {
    return (await this.find(image)).map(({ text }) => text);
  }

  async find(image: RgbaImage): Promise<FoundQrCode[]> {
    const found: FoundQrCode[] = [];
    await decodeQRBatch([image], {
      ...this.options,
      pointsOnDetect: (points, result) => {
        if (typeof result === 'string') {
          const { x, y, width, height } = points.boundingBox;
          found.push({ text: result, box: { x, y, width, height } });
        }
      },
    });
    return ReadingOrder.arrange(found);
  }
}
