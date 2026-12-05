/** Reads 16 and 32-bit integers of a TIFF block, in its byte order. */
class TiffReader {
  constructor(
    private readonly view: DataView,
    private readonly little: boolean,
  ) {}

  uint16(offset: number): number | undefined {
    return offset + 2 <= this.view.byteLength
      ? this.view.getUint16(offset, this.little)
      : undefined;
  }

  uint32(offset: number): number | undefined {
    return offset + 4 <= this.view.byteLength
      ? this.view.getUint32(offset, this.little)
      : undefined;
  }
}

const EXIF_HEADER = [0x45, 0x78, 0x69, 0x66, 0, 0]; // "Exif\0\0"
const ORIENTATION_TAG = 0x0112;

/** The orientation tag of a TIFF block (the body of an EXIF segment, after its header). */
function tiffOrientation(tiff: Uint8Array): number | undefined {
  const order = String.fromCharCode(tiff[0] ?? 0, tiff[1] ?? 0);
  if (order !== 'II' && order !== 'MM') {
    return undefined;
  }
  const read = new TiffReader(
    new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength),
    order === 'II',
  );
  const ifd = read.uint32(4);
  const count = ifd === undefined ? undefined : read.uint16(ifd);
  if (ifd === undefined || count === undefined) {
    return undefined;
  }
  for (let entry = 0; entry < count; entry += 1) {
    const at = ifd + 2 + entry * 12;
    if (read.uint16(at) === ORIENTATION_TAG) {
      return read.uint16(at + 8);
    }
  }
  return undefined;
}

/**
 * The EXIF orientation of a JPEG (1 to 8; 1 is upright), as set by phones that store the
 * picture sideways. The browser applies it when decoding; it matters when the original is kept
 * without re-encoding, because removing the EXIF block removes this tag too.
 */
export const ExifOrientation = {
  /** The orientation, 1 when the file says nothing. */
  read(jpeg: Uint8Array): number {
    let offset = 2;
    while (offset + 4 <= jpeg.length && jpeg[offset] === 0xff) {
      const marker = jpeg[offset + 1] ?? 0;
      const length = ((jpeg[offset + 2] ?? 0) << 8) | (jpeg[offset + 3] ?? 0);
      if (marker === 0xda || length < 2) {
        break; // Image data starts: no metadata after it.
      }
      const body = jpeg.subarray(offset + 4, offset + 2 + length);
      if (marker === 0xe1 && EXIF_HEADER.every((byte, index) => body[index] === byte)) {
        return tiffOrientation(body.subarray(EXIF_HEADER.length)) ?? 1;
      }
      offset += 2 + length;
    }
    return 1;
  },
};
