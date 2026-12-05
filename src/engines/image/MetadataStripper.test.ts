import { ExifOrientation } from './ExifOrientation';
import {
  concat,
  contains,
  forgedJpeg,
  forgedPng,
  forgedWebp,
  jpegMarkers,
  jpegSegment,
  pngChunks,
  webpChunks,
} from './forgedFiles';
import { ImageError } from './ImageError';
import { ImageSignature } from './ImageSignature';
import { MetadataStripper } from './MetadataStripper';

describe('MetadataStripper, JPEG', () => {
  const photo = forgedJpeg();

  it('removes EXIF (GPS), XMP, MPF, Photoshop blocks and comments', () => {
    expect(jpegMarkers(photo)).toEqual([
      0xe0, 0xe1, 0xe1, 0xe2, 0xed, 0xfe, 0xe2, 0xee, 0xc0, 0xc4, 0xda,
    ]);

    const clean = MetadataStripper.strip(photo, 'jpeg');

    expect(jpegMarkers(clean)).toEqual([0xe0, 0xe2, 0xee, 0xc0, 0xc4, 0xda]);
    for (const trace of ['Exif', 'xap/1.0', 'MPF', 'Photoshop', 'taken by', 'Zap']) {
      expect(contains(clean, trace)).toBe(false);
    }
  });

  it('keeps the ICC profile and the picture data, and drops the second picture after it', () => {
    const clean = MetadataStripper.strip(photo, 'jpeg');

    expect(contains(clean, 'ICC_PROFILE')).toBe(true);
    expect([...clean.slice(-9)]).toEqual([0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56, 0xff, 0xd9]);
    expect(ImageSignature.detect(clean)).toBe('jpeg');
  });

  it('leaves a clean JPEG as it is', () => {
    const plain = forgedJpeg({ metadata: false });

    expect(MetadataStripper.strip(plain, 'jpeg')).toEqual(plain);
  });

  it.each([
    ['garbage between segments', concat([0xff, 0xd8], [0x00, 0x01, 0x02, 0x03])],
    ['a segment running past the end', concat([0xff, 0xd8, 0xff, 0xe1, 0x10, 0x00, 1])],
    ['no image data', concat([0xff, 0xd8], jpegSegment(0xe0, [1, 2]))],
  ])('refuses a JPEG with %s', (_, file) => {
    expect(() => MetadataStripper.strip(file, 'jpeg')).toThrow(ImageError);
  });
});

describe('MetadataStripper, PNG', () => {
  it('removes eXIf, texts and date chunks, keeps the rest, stops at IEND', () => {
    const png = forgedPng(['iCCP', 'eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME', 'pHYs']);

    const clean = MetadataStripper.strip(png, 'png');

    expect(pngChunks(clean)).toEqual(['IHDR', 'iCCP', 'pHYs', 'IDAT', 'IEND']);
    expect(contains(clean, 'trailing')).toBe(false);
  });

  it('refuses a PNG cut before its end', () => {
    const png = forgedPng(['tEXt']);

    expect(() => MetadataStripper.strip(png.slice(0, png.length - 20), 'png')).toThrow(ImageError);
  });
});

describe('MetadataStripper, WebP', () => {
  it('removes EXIF and XMP chunks, clears their flags and fixes the RIFF size', () => {
    const clean = MetadataStripper.strip(forgedWebp(), 'webp');

    expect(webpChunks(clean)).toEqual(['VP8X', 'ICCP', 'VP8L']);
    expect((clean[20] ?? 0) & 0x0c).toBe(0);
    expect((clean[20] ?? 0) & 0x30).toBe(0x30); // ICC and alpha flags stay.
    expect(new DataView(clean.buffer).getUint32(4, true)).toBe(clean.length - 8);
    expect(ImageSignature.detect(clean)).toBe('webp');
  });

  it('refuses a chunk announcing more bytes than the file has', () => {
    const webp = forgedWebp();
    new DataView(webp.buffer).setUint32(16, 10_000, true);

    expect(() => MetadataStripper.strip(webp, 'webp')).toThrow(ImageError);
  });
});

describe('MetadataStripper.canStrip', () => {
  it('handles JPEG, PNG and WebP only', () => {
    expect(
      ['jpeg', 'png', 'webp', 'gif', 'bmp', 'avif'].map((f) =>
        MetadataStripper.canStrip(f as never),
      ),
    ).toEqual([true, true, true, false, false, false]);
  });
});

describe('ExifOrientation', () => {
  it('reads the orientation a phone wrote', () => {
    expect(ExifOrientation.read(forgedJpeg({ orientation: 6 }))).toBe(6);
  });

  it('says upright when there is no EXIF, or an unreadable one', () => {
    expect(ExifOrientation.read(forgedJpeg({ metadata: false }))).toBe(1);
    const broken = concat(
      [0xff, 0xd8],
      jpegSegment(0xe1, [...new TextEncoder().encode('Exif\0\0'), 0x58, 0x58]),
    );
    expect(ExifOrientation.read(broken)).toBe(1);
    const noTag = concat(
      [0xff, 0xd8],
      jpegSegment(0xe1, [
        ...new TextEncoder().encode('Exif\0\0'),
        0x49,
        0x49,
        42,
        0,
        8,
        0,
        0,
        0,
        0,
        0,
      ]),
    );
    expect(ExifOrientation.read(noTag)).toBe(1);
    const cut = concat(
      [0xff, 0xd8],
      jpegSegment(0xe1, [...new TextEncoder().encode('Exif\0\0'), 0x4d, 0x4d, 0, 42]),
    );
    expect(ExifOrientation.read(cut)).toBe(1);
  });

  it('stops at the image data, and on a broken segment', () => {
    expect(ExifOrientation.read(concat([0xff, 0xd8, 0xff, 0xe1, 0, 0]))).toBe(1);
  });
});
