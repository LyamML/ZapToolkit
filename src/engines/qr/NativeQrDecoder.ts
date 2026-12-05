import { ReadingOrder, type FoundQrCode, type QrFinder } from './QrFinder';
import type { RgbaImage } from './RgbaImage';

/** What the engine uses of the browser's `BarcodeDetector` (not yet in TypeScript's DOM types). */
export interface BarcodeDetectorLike {
  detect(source: unknown): Promise<
    readonly {
      readonly rawValue: string;
      readonly boundingBox: { x: number; y: number; width: number; height: number };
    }[]
  >;
}

export interface BarcodeDetectorConstructor {
  new (options: { formats: string[] }): BarcodeDetectorLike;
  getSupportedFormats(): Promise<string[]>;
}

/** Where `BarcodeDetector` may live: `globalThis` in the browser, a fake in tests. */
export interface BarcodeRuntime {
  readonly BarcodeDetector?: BarcodeDetectorConstructor;
}

/**
 * {@link QrFinder} on top of the browser's own `BarcodeDetector`, tried first when the browser
 * has it and it knows `qr_code` (D-043 § 1). Where it is missing (Chrome on Windows and Linux,
 * Firefox), it finds nothing, and the fallback reads with the `qr` library.
 */
export class NativeQrDecoder implements QrFinder {
  private detector: Promise<BarcodeDetectorLike | undefined> | undefined;

  /**
   * @param runtime Holds `BarcodeDetector` when the browser has it.
   * @param toSource Turns raw pixels into something the detector accepts (an `ImageData`).
   */
  constructor(
    private readonly runtime: BarcodeRuntime,
    private readonly toSource: (image: RgbaImage) => unknown,
  ) {}

  async decode(image: RgbaImage): Promise<string[]> {
    return (await this.find(image)).map(({ text }) => text);
  }

  /** Nothing when the browser cannot read QR codes; the detector's errors are passed on. */
  async find(image: RgbaImage): Promise<FoundQrCode[]> {
    this.detector ??= this.load();
    const detector = await this.detector;
    if (detector === undefined) {
      return [];
    }
    const results = await detector.detect(this.toSource(image));
    return ReadingOrder.arrange(
      results.map(({ rawValue, boundingBox: { x, y, width, height } }) => ({
        text: rawValue,
        box: { x, y, width, height },
      })),
    );
  }

  private async load(): Promise<BarcodeDetectorLike | undefined> {
    const Detector = this.runtime.BarcodeDetector;
    if (Detector === undefined) {
      return undefined;
    }
    const formats = await Detector.getSupportedFormats().catch((): string[] => []);
    return formats.includes('qr_code') ? new Detector({ formats: ['qr_code'] }) : undefined;
  }
}
