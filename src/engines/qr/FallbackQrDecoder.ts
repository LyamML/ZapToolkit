import type { FoundQrCode, QrFinder } from './QrFinder';
import type { RgbaImage } from './RgbaImage';

/**
 * Reads with a first finder, then with a second one if the first fails or finds nothing
 * (spec § 4.2): the browser's `BarcodeDetector`, then the `qr` library.
 */
export class FallbackQrDecoder implements QrFinder {
  constructor(
    private readonly first: QrFinder,
    private readonly then: QrFinder,
  ) {}

  async decode(image: RgbaImage): Promise<string[]> {
    return (await this.find(image)).map(({ text }) => text);
  }

  async find(image: RgbaImage): Promise<FoundQrCode[]> {
    try {
      const found = await this.first.find(image);
      if (found.length > 0) {
        return found;
      }
    } catch {
      // A browser detector may fail on some images; the library gets its chance.
    }
    return this.then.find(image);
  }
}
