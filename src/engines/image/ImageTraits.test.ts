import { concat, exifTiff, forgedGif, forgedJpeg, pngWith, webpWith } from './forgedFiles';
import { ImageTraitsReader } from './ImageTraits';

const EXIF_HEADER = Array.from(new TextEncoder().encode('Exif\0\0'));
const VP8L = ['VP8L', [0x2f, 1, 2, 3, 4]] as const;

describe('ImageTraitsReader, orientation (A3)', () => {
  it('reads it from the EXIF of a JPEG head', () => {
    expect(ImageTraitsReader.read(forgedJpeg({ orientation: 6 }), 'jpeg')).toEqual({
      orientation: 6,
      animated: false,
    });
  });

  it('says unknown when a JPEG head stops before the image data', () => {
    expect(ImageTraitsReader.read(forgedJpeg().subarray(0, 30), 'jpeg').orientation).toBe(
      undefined,
    );
  });

  it('reads the eXIf chunk of a PNG', () => {
    expect(ImageTraitsReader.read(pngWith([['eXIf', exifTiff(6)]]), 'png')).toEqual({
      orientation: 6,
      animated: false,
    });
    expect(ImageTraitsReader.read(pngWith([['pHYs', [1, 2]]]), 'png').orientation).toBe(1);
  });

  it('reads the EXIF chunk of a WebP, with or without its header', () => {
    expect(ImageTraitsReader.read(webpWith([VP8L, ['EXIF', exifTiff(8)]]), 'webp')).toEqual({
      orientation: 8,
      animated: false,
    });
    const headed = webpWith([VP8L, ['EXIF', [...EXIF_HEADER, ...exifTiff(3)]]]);
    expect(ImageTraitsReader.read(headed, 'webp').orientation).toBe(3);
  });

  it('says unknown when a PNG or WebP chunk runs past the file', () => {
    const png = pngWith([['eXIf', exifTiff(1)]]);
    expect(ImageTraitsReader.read(png.subarray(0, 40), 'png').orientation).toBeUndefined();
    const webp = webpWith([VP8L, ['EXIF', exifTiff(1)]]);
    expect(ImageTraitsReader.read(webp.subarray(0, 40), 'webp').orientation).toBeUndefined();
  });

  it('has nothing to say about the other formats', () => {
    expect(ImageTraitsReader.read(new Uint8Array(10), 'bmp')).toEqual({
      orientation: 1,
      animated: false,
    });
  });
});

describe('ImageTraitsReader, animation (A7)', () => {
  it('tells an animated GIF from a still one', () => {
    expect(ImageTraitsReader.read(forgedGif(1), 'gif').animated).toBe(false);
    expect(ImageTraitsReader.read(forgedGif(2), 'gif').animated).toBe(true);
  });

  it('stops on a broken GIF without calling it animated', () => {
    const gif = forgedGif(2);
    expect(ImageTraitsReader.read(gif.subarray(0, 40), 'gif').animated).toBe(false);
    expect(ImageTraitsReader.read(concat(gif.subarray(0, 32), [0x99]), 'gif').animated).toBe(false);
  });

  it('reads the GIF frames after a local palette', () => {
    const gif = forgedGif(2);
    // Gives the first frame a local palette of 2 colours, inserted after its descriptor.
    const descriptor = 13 + 6 + 19 + 8;
    const local = concat(
      gif.subarray(0, descriptor + 9),
      [0x80],
      [1, 2, 3, 4, 5, 6],
      gif.subarray(descriptor + 10),
    );
    expect(ImageTraitsReader.read(local, 'gif').animated).toBe(true);
  });

  it('finds the acTL chunk of an APNG', () => {
    expect(ImageTraitsReader.read(pngWith([['acTL', [0, 0, 0, 2, 0, 0, 0, 0]]]), 'png')).toEqual({
      orientation: 1,
      animated: true,
    });
  });

  it('finds an animated WebP by its VP8X flag or its ANIM chunk', () => {
    const flagged = webpWith([['VP8X', [0x02, 0, 0, 0, 0, 0, 0, 0, 0, 0]], VP8L]);
    expect(ImageTraitsReader.read(flagged, 'webp').animated).toBe(true);
    const still = webpWith([['VP8X', [0x10, 0, 0, 0, 0, 0, 0, 0, 0, 0]], VP8L]);
    expect(ImageTraitsReader.read(still, 'webp').animated).toBe(false);
    const anim = webpWith([
      ['ANIM', [0, 0, 0, 0, 0, 0]],
      ['ANMF', [1, 2]],
    ]);
    expect(ImageTraitsReader.read(anim, 'webp').animated).toBe(true);
  });
});
