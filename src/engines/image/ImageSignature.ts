/**
 * Raster formats the browser decodes itself (AVIF: every current browser). SVG is left out on
 * purpose: it is text that can hold code, read apart by `SvgSignature`.
 */
export type ImageFormat = 'png' | 'jpeg' | 'webp' | 'gif' | 'bmp' | 'avif';

export interface ImageSize {
  readonly width: number;
  readonly height: number;
}

/** Bytes read in one go at the start of a file: every header, and most JPEG metadata. */
const HEAD_BYTES = 64 * 1024;
/**
 * How far into a JPEG its frame header is searched for. Metadata (EXIF, XMP, ICC profile,
 * Photoshop blocks) comes before it and can be large; past this, the file is called unreadable.
 */
export const JPEG_SCAN_LIMIT = 1024 * 1024;

/** The part of a `Blob` the signature reads; any file-like object will do. */
export interface ByteSource {
  readonly size: number;
  slice(start: number, end: number): { arrayBuffer(): Promise<ArrayBuffer> };
}

/** What a file's first bytes say: its real format, and its size when the header holds it. */
export interface ImageHeader {
  readonly format: ImageFormat | undefined;
  readonly size: ImageSize | undefined;
}

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff];
const GIF87 = [0x47, 0x49, 0x46, 0x38, 0x37, 0x61];
const GIF89 = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61];
const BMP = [0x42, 0x4d];
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];

/** ISO-BMFF brands (the `ftyp` box) of an AVIF image or sequence. */
const AVIF_BRANDS = new Set(['avif', 'avis']);
/** Brands of a HEIC / HEIF photo (iPhone), which only Safari decodes: refused by name. */
const HEIC_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis']);
/** Generic HEIF brands: a HEIC when no AVIF brand is there. */
const HEIF_BRANDS = new Set(['mif1', 'msf1']);

/** JPEG start-of-frame markers: C0 to CF, except DHT (C4), JPG (C8) and DAC (CC). */
const NOT_FRAMES = new Set([0xc4, 0xc8, 0xcc]);

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

/** Reads unsigned integers, or `undefined` past the end of the bytes. */
class Reader {
  constructor(private readonly bytes: Uint8Array) {}

  private byte(offset: number): number | undefined {
    return this.bytes[offset];
  }

  uint16be(offset: number): number | undefined {
    const [a, b] = [this.byte(offset), this.byte(offset + 1)];
    return a === undefined || b === undefined ? undefined : (a << 8) | b;
  }

  uint16le(offset: number): number | undefined {
    const value = this.uint16be(offset);
    return value === undefined ? undefined : ((value & 0xff) << 8) | (value >> 8);
  }

  uint24le(offset: number): number | undefined {
    const low = this.uint16le(offset);
    const high = this.byte(offset + 2);
    return low === undefined || high === undefined ? undefined : low + high * 0x10000;
  }

  uint32be(offset: number): number | undefined {
    const high = this.uint16be(offset);
    const low = this.uint16be(offset + 2);
    return high === undefined || low === undefined ? undefined : high * 0x10000 + low;
  }

  int32le(offset: number): number | undefined {
    const low = this.uint16le(offset);
    const high = this.uint16le(offset + 2);
    return low === undefined || high === undefined ? undefined : ((high << 16) | low) >> 0;
  }
}

function size(width: number | undefined, height: number | undefined): ImageSize | undefined {
  if (width === undefined || height === undefined || width <= 0 || height <= 0) {
    return undefined;
  }
  return { width, height };
}

/** What one JPEG segment says: the size (a frame), where the next segment starts, or nothing. */
type JpegStep = { readonly size: ImageSize | undefined } | { readonly next: number } | undefined;

/** Reads the segment at `offset`, given at least its first 9 bytes. */
function jpegStep(segment: Uint8Array, offset: number): JpegStep {
  if (segment[0] !== 0xff) {
    return undefined;
  }
  const marker = segment[1] ?? 0;
  if (marker === 0xff) {
    return { next: offset + 1 }; // A fill byte before the marker.
  }
  const read = new Reader(segment);
  if (marker >= 0xc0 && marker <= 0xcf && !NOT_FRAMES.has(marker)) {
    return { size: size(read.uint16be(7), read.uint16be(5)) };
  }
  const length = read.uint16be(2) ?? 0;
  return length < 2 ? undefined : { next: offset + 2 + length };
}

function jpegSize(bytes: Uint8Array): ImageSize | undefined {
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    const step = jpegStep(bytes.subarray(offset, offset + 9), offset);
    if (step === undefined || 'size' in step) {
      return step?.size;
    }
    offset = step.next;
  }
  return undefined;
}

/** Walks the JPEG segment by segment, reading past the first bytes only when it must. */
async function jpegSizeIn(source: ByteSource, head: Uint8Array): Promise<ImageSize | undefined> {
  let offset = 2;
  while (offset + 4 <= Math.min(source.size, JPEG_SCAN_LIMIT)) {
    const segment =
      offset + 9 <= head.length
        ? head.subarray(offset, offset + 9)
        : new Uint8Array(await source.slice(offset, offset + 9).arrayBuffer());
    const step = jpegStep(segment, offset);
    if (step === undefined || 'size' in step) {
      return step?.size;
    }
    offset = step.next;
  }
  return undefined;
}

/** The brands of an ISO-BMFF file (AVIF, HEIC, MP4…): major first, then compatible ones. */
function ftypBrands(bytes: Uint8Array): string[] {
  const read = new Reader(bytes);
  const boxSize = read.uint32be(0) ?? 0;
  if (!startsWith(bytes, [0x66, 0x74, 0x79, 0x70], 4) || boxSize < 16) {
    return [];
  }
  const end = Math.min(boxSize, bytes.length);
  const brands = [String.fromCharCode(...bytes.slice(8, 12))];
  for (let offset = 16; offset + 4 <= end; offset += 4) {
    brands.push(String.fromCharCode(...bytes.slice(offset, offset + 4)));
  }
  return brands;
}

/** An ISO-BMFF box: its type, where its content starts and where it ends. */
interface IsoBox {
  readonly type: string;
  readonly body: number;
  readonly end: number;
}

/** The box at `offset`, or `undefined` when it is malformed or runs past `limit`. */
function boxAt(bytes: Uint8Array, offset: number, limit: number): IsoBox | undefined {
  const read = new Reader(bytes);
  const declared = read.uint32be(offset);
  if (declared === undefined || offset + 8 > limit) {
    return undefined;
  }
  let header = 8;
  let length = declared;
  if (declared === 1) {
    // A 64-bit size: anything past 4 GB cannot be in the head anyway.
    const high = read.uint32be(offset + 8);
    const low = read.uint32be(offset + 12);
    if (high !== 0 || low === undefined) {
      return undefined;
    }
    header = 16;
    length = low;
  } else if (declared === 0) {
    length = limit - offset; // Up to the end of the parent.
  }
  if (length < header || offset + length > limit) {
    return undefined;
  }
  const type = String.fromCharCode(...bytes.slice(offset + 4, offset + 8));
  return { type, body: offset + header, end: offset + length };
}

/** The boxes between `start` and `end`, in order; `undefined` when one is broken. */
function isoBoxes(bytes: Uint8Array, start: number, end: number): IsoBox[] | undefined {
  const found: IsoBox[] = [];
  for (let offset = start; offset < end;) {
    const box = boxAt(bytes, offset, end);
    if (box === undefined) {
      return undefined;
    }
    found.push(box);
    offset = box.end;
  }
  return found;
}

/** The first box of a type among `boxes`, read inside; `undefined` when missing or broken. */
function childrenOf(
  bytes: Uint8Array,
  boxes: readonly IsoBox[] | undefined,
  type: string,
  fullBox = false,
): IsoBox[] | undefined {
  const parent = boxes?.find((candidate) => candidate.type === type);
  return parent && isoBoxes(bytes, parent.body + (fullBox ? 4 : 0), parent.end);
}

/**
 * The size of an AVIF, from the `ispe` (image spatial extent) properties found where the
 * format puts them: `meta` → `iprp` → `ipco`. A file may hold several (thumbnail, alpha
 * plane): the largest counts, so a bomb cannot hide behind a small thumbnail. When `meta`
 * runs past the head read, the size is unknown and the image is refused as unreadable.
 */
function avifSize(bytes: Uint8Array, read: Reader): ImageSize | undefined {
  const top: IsoBox[] = [];
  // The top level is read up to `meta`: the media data after it may run past the head.
  for (let offset = 0; top.at(-1)?.type !== 'meta';) {
    const box = boxAt(bytes, offset, bytes.length);
    if (box === undefined) {
      return undefined;
    }
    top.push(box);
    offset = box.end;
  }
  const ipco = childrenOf(
    bytes,
    childrenOf(bytes, childrenOf(bytes, top, 'meta', true), 'iprp'),
    'ipco',
  );
  let largest: ImageSize | undefined;
  for (const box of ipco ?? []) {
    if (box.type === 'ispe') {
      const found = size(read.uint32be(box.body + 4), read.uint32be(box.body + 8));
      if (found && (!largest || found.width * found.height > largest.width * largest.height)) {
        largest = found;
      }
    }
  }
  return largest;
}

function webpSize(bytes: Uint8Array, read: Reader): ImageSize | undefined {
  const chunk = String.fromCharCode(...bytes.slice(12, 16));
  switch (chunk) {
    case 'VP8 ': {
      const width = read.uint16le(26);
      const height = read.uint16le(28);
      return size(width === undefined ? undefined : width & 0x3fff, height && height & 0x3fff);
    }
    case 'VP8L': {
      const low = read.uint16le(21);
      const high = read.uint16le(23);
      if (low === undefined || high === undefined) {
        return undefined;
      }
      const bits = low + high * 0x10000;
      return size((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
    }
    case 'VP8X': {
      const width = read.uint24le(24);
      const height = read.uint24le(27);
      return size(width && width + 1, height && height + 1);
    }
    default:
      return undefined;
  }
}

/**
 * Tells an image's real format and size from its first bytes, never from its name or its
 * announced type (security.md § 5). The size comes from the header, so a decompression bomb
 * (a tiny file announcing 50 000 × 50 000 px) is refused before anything decodes it.
 */
export const ImageSignature = {
  detect(bytes: Uint8Array): ImageFormat | undefined {
    if (startsWith(bytes, PNG)) {
      return 'png';
    }
    if (startsWith(bytes, JPEG)) {
      return 'jpeg';
    }
    if (startsWith(bytes, GIF87) || startsWith(bytes, GIF89)) {
      return 'gif';
    }
    if (startsWith(bytes, RIFF) && startsWith(bytes, WEBP, 8)) {
      return 'webp';
    }
    if (startsWith(bytes, BMP) && bytes.length >= 26) {
      return 'bmp';
    }
    if (ftypBrands(bytes).some((brand) => AVIF_BRANDS.has(brand))) {
      return 'avif';
    }
    return undefined;
  },

  /** A HEIC / HEIF photo: not decoded by Zap (D-050), recognised to be refused clearly. */
  isHeic(bytes: Uint8Array): boolean {
    const brands = ftypBrands(bytes);
    if (brands.some((brand) => AVIF_BRANDS.has(brand))) {
      return false;
    }
    return brands.some((brand) => HEIC_BRANDS.has(brand) || HEIF_BRANDS.has(brand));
  },

  /** Width and height announced by the header, or `undefined` when it cannot be read. */
  dimensions(bytes: Uint8Array): ImageSize | undefined {
    const read = new Reader(bytes);
    switch (ImageSignature.detect(bytes)) {
      case 'png':
        return size(read.uint32be(16), read.uint32be(20));
      case 'jpeg':
        return jpegSize(bytes);
      case 'gif':
        return size(read.uint16le(6), read.uint16le(8));
      case 'bmp': {
        const height = read.int32le(22);
        return size(read.int32le(18), height === undefined ? undefined : Math.abs(height));
      }
      case 'webp':
        return webpSize(bytes, read);
      case 'avif':
        return avifSize(bytes, read);
      case undefined:
        return undefined;
    }
  },

  /**
   * Format and size of a file. A JPEG is walked segment by segment, so large metadata before
   * its frame does not hide the size (up to `JPEG_SCAN_LIMIT`).
   */
  async inspect(source: ByteSource): Promise<ImageHeader> {
    const head = new Uint8Array(await source.slice(0, HEAD_BYTES).arrayBuffer());
    const format = ImageSignature.detect(head);
    if (format === 'jpeg') {
      return { format, size: await jpegSizeIn(source, head) };
    }
    return { format, size: ImageSignature.dimensions(head) };
  },
};
