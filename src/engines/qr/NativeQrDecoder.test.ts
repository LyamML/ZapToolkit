import { FallbackQrDecoder } from './FallbackQrDecoder';
import { NativeQrDecoder, type BarcodeDetectorConstructor } from './NativeQrDecoder';
import { ReadingOrder, type FoundQrCode, type QrFinder } from './QrFinder';
import type { RgbaImage } from './RgbaImage';

const IMAGE: RgbaImage = { width: 1, height: 1, data: new Uint8ClampedArray(4) };

function detected(text: string, x: number, y: number) {
  return { rawValue: text, boundingBox: { x, y, width: 10, height: 10 } };
}

/** A fake BarcodeDetector class that knows the given formats and finds the given codes. */
function fakeDetector(
  formats: string[],
  results: ReturnType<typeof detected>[],
  fail = false,
): BarcodeDetectorConstructor & { created: { formats: string[] }[] } {
  const created: { formats: string[] }[] = [];
  class Fake {
    static created = created;
    constructor(options: { formats: string[] }) {
      created.push(options);
    }
    static getSupportedFormats(): Promise<string[]> {
      return Promise.resolve(formats);
    }
    detect(): Promise<ReturnType<typeof detected>[]> {
      return fail ? Promise.reject(new Error('detector failed')) : Promise.resolve(results);
    }
  }
  return Fake;
}

function finder(found: FoundQrCode[] | Error): QrFinder & { calls: number } {
  const fake = {
    calls: 0,
    find(): Promise<FoundQrCode[]> {
      fake.calls += 1;
      return found instanceof Error ? Promise.reject(found) : Promise.resolve(found);
    },
    async decode(): Promise<string[]> {
      return (await fake.find()).map(({ text }) => text);
    },
  };
  return fake;
}

const code = (text: string): FoundQrCode => ({ text, box: { x: 0, y: 0, width: 1, height: 1 } });

describe('NativeQrDecoder', () => {
  it('finds nothing when the browser has no BarcodeDetector', async () => {
    expect(await new NativeQrDecoder({}, () => IMAGE).decode(IMAGE)).toEqual([]);
  });

  it('finds nothing when the detector does not know QR codes', async () => {
    const Detector = fakeDetector(['ean_13'], [detected('x', 0, 0)]);

    expect(
      await new NativeQrDecoder({ BarcodeDetector: Detector }, () => IMAGE).decode(IMAGE),
    ).toEqual([]);
  });

  it('asks only for QR codes, once, and gives every code in reading order', async () => {
    const Detector = fakeDetector(
      ['qr_code', 'ean_13'],
      [detected('bottom', 0, 200), detected('right', 100, 0), detected('left', 0, 2)],
    );
    const decoder = new NativeQrDecoder({ BarcodeDetector: Detector }, () => IMAGE);

    expect(await decoder.decode(IMAGE)).toEqual(['left', 'right', 'bottom']);
    await decoder.decode(IMAGE);
    expect(Detector.created).toEqual([{ formats: ['qr_code'] }]);
  });

  it('keeps the position of each code', async () => {
    const Detector = fakeDetector(['qr_code'], [detected('a', 5, 6)]);

    expect(
      await new NativeQrDecoder({ BarcodeDetector: Detector }, () => IMAGE).find(IMAGE),
    ).toEqual([{ text: 'a', box: { x: 5, y: 6, width: 10, height: 10 } }]);
  });

  it('passes the detector’s errors on', async () => {
    const Detector = fakeDetector(['qr_code'], [], true);

    await expect(
      new NativeQrDecoder({ BarcodeDetector: Detector }, () => IMAGE).find(IMAGE),
    ).rejects.toThrow('detector failed');
  });
});

describe('FallbackQrDecoder', () => {
  it('does not call the library when the browser finds a code', async () => {
    const library = finder([code('lib')]);

    expect(await new FallbackQrDecoder(finder([code('native')]), library).decode(IMAGE)).toEqual([
      'native',
    ]);
    expect(library.calls).toBe(0);
  });

  it('reads with the library when the browser finds nothing', async () => {
    expect(await new FallbackQrDecoder(finder([]), finder([code('lib')])).decode(IMAGE)).toEqual([
      'lib',
    ]);
  });

  it('reads with the library when the browser detector fails', async () => {
    const decoder = new FallbackQrDecoder(finder(new Error('boom')), finder([code('lib')]));

    expect(await decoder.find(IMAGE)).toEqual([code('lib')]);
  });

  it('reads with the library when the browser has no detector', async () => {
    const decoder = new FallbackQrDecoder(
      new NativeQrDecoder({}, () => IMAGE),
      finder([code('lib')]),
    );

    expect(await decoder.decode(IMAGE)).toEqual(['lib']);
  });
});

describe('ReadingOrder', () => {
  const at = (text: string, x: number, y: number): FoundQrCode => ({
    text,
    box: { x, y, width: 20, height: 20 },
  });

  it('lists top to bottom, then left to right, on the same row', () => {
    const arranged = ReadingOrder.arrange([at('c', 0, 100), at('b', 50, 5), at('a', 0, 0)]);

    expect(arranged.map(({ text }) => text)).toEqual(['a', 'b', 'c']);
  });

  it('lists the same content once', () => {
    expect(ReadingOrder.arrange([at('a', 0, 0), at('a', 100, 100)])).toHaveLength(1);
  });

  it('stops at 10 codes', () => {
    const many = Array.from({ length: 12 }, (_, index) => at(String(index), 0, index * 100));

    expect(ReadingOrder.arrange(many)).toHaveLength(ReadingOrder.MAX_CODES);
  });
});
