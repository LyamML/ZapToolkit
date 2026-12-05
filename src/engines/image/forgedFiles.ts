/**
 * Test helpers: image files forged byte by byte, with metadata blocks where a camera puts
 * them (EXIF with a made-up GPS position, XMP, comments). No real photo, no personal data.
 */

const ascii = (text: string): number[] => Array.from(new TextEncoder().encode(text));

export function concat(
  ...parts: readonly (Uint8Array | readonly number[])[]
): Uint8Array<ArrayBuffer> {
  const file = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    file.set(part, offset);
    offset += part.length;
  }
  return file;
}

const u16le = (value: number): number[] => [value & 0xff, (value >> 8) & 0xff];
const u32le = (value: number): number[] => [...u16le(value & 0xffff), ...u16le(value >>> 16)];
const u32be = (value: number): number[] => [
  (value >>> 24) & 0xff,
  (value >>> 16) & 0xff,
  (value >>> 8) & 0xff,
  value & 0xff,
];

/** One IFD entry of a little-endian TIFF block: tag, type, count, value or offset. */
function entry(tag: number, type: number, count: number, value: number[]): number[] {
  return [...u16le(tag), ...u16le(type), ...u32le(count), ...value, 0, 0, 0, 0].slice(0, 12);
}

/**
 * A TIFF block as found in an EXIF segment: orientation, camera make "Zap", and a GPS IFD
 * with a made-up position (48° 51′ N, 2° 21′ E).
 */
export function exifTiff(orientation = 1): number[] {
  const ifd0 = 8;
  const ifd0Size = 2 + 3 * 12 + 4;
  const gps = ifd0 + ifd0Size;
  const gpsSize = 2 + 5 * 12 + 4;
  const latitude = gps + gpsSize;
  const longitude = latitude + 24;
  const rational = (...values: number[]): number[] =>
    values.flatMap((v) => [...u32le(v), ...u32le(1)]);
  return [
    ...ascii('II'),
    ...u16le(42),
    ...u32le(ifd0),
    ...u16le(3),
    ...entry(0x0112, 3, 1, u16le(orientation)),
    ...entry(0x010f, 2, 4, ascii('Zap\0')),
    ...entry(0x8825, 4, 1, u32le(gps)),
    ...u32le(0),
    ...u16le(5),
    ...entry(0x0000, 1, 4, [2, 3, 0, 0]),
    ...entry(0x0001, 2, 2, ascii('N\0')),
    ...entry(0x0002, 5, 3, u32le(latitude)),
    ...entry(0x0003, 2, 2, ascii('E\0')),
    ...entry(0x0004, 5, 3, u32le(longitude)),
    ...u32le(0),
    ...rational(48, 51, 24),
    ...rational(2, 21, 7),
  ];
}

export function jpegSegment(marker: number, body: readonly number[]): number[] {
  const length = body.length + 2;
  return [0xff, marker, length >> 8, length & 0xff, ...body];
}

export interface ForgedJpeg {
  readonly orientation?: number;
  /** Adds every metadata block: EXIF with GPS, XMP, Photoshop IPTC, comment, MPF image. */
  readonly metadata?: boolean;
}

/**
 * A JPEG with the structure of a phone photo: JFIF, EXIF (GPS), XMP, ICC profile, Photoshop
 * block, comment, frame, tables, scan data (with stuffed 0xFF bytes) and, after the end, a
 * second picture as the MPF format adds (with its own EXIF).
 */
export function forgedJpeg({
  orientation = 1,
  metadata = true,
}: ForgedJpeg = {}): Uint8Array<ArrayBuffer> {
  const exif = jpegSegment(0xe1, [...ascii('Exif\0\0'), ...exifTiff(orientation)]);
  const blocks = metadata
    ? [
        exif,
        jpegSegment(0xe1, [...ascii('http://ns.adobe.com/xap/1.0/\0'), ...ascii('<x:xmpmeta/>')]),
        jpegSegment(0xe2, [...ascii('MPF\0'), 1, 2, 3]),
        jpegSegment(0xed, [...ascii('Photoshop 3.0\0'), 4, 5]),
        jpegSegment(0xfe, ascii('taken by someone')),
      ]
    : [];
  return concat(
    [0xff, 0xd8],
    jpegSegment(0xe0, [...ascii('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0]),
    ...blocks,
    jpegSegment(0xe2, [...ascii('ICC_PROFILE\0'), 1, 1, 9, 9]),
    jpegSegment(0xee, [...ascii('Adobe'), 0, 100]),
    jpegSegment(0xc0, [8, 0, 2, 0, 3, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]),
    jpegSegment(0xc4, [0, 0, 0]),
    jpegSegment(0xda, [3, 1, 0, 2, 0x11, 3, 0x11, 0, 0x3f, 0]),
    [0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56],
    [0xff, 0xd9],
    metadata ? [0xff, 0xd8, ...exif, 0xff, 0xd9] : [],
  );
}

function pngChunk(type: string, data: readonly number[]): number[] {
  return [...u32be(data.length), ...ascii(type), ...data, 0, 0, 0, 0];
}

/** A PNG with its header, the chunks named, its data and its end, then trailing bytes. */
export function forgedPng(extra: readonly string[]): Uint8Array<ArrayBuffer> {
  return concat(
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    pngChunk('IHDR', [...u32be(2), ...u32be(3), 8, 6, 0, 0, 0]),
    ...extra.map((type) => pngChunk(type, ascii(`${type} data`))),
    pngChunk('IDAT', [1, 2, 3]),
    pngChunk('IEND', []),
    ascii('trailing'),
  );
}

/** The chunk types of a PNG, in order. */
export function pngChunks(png: Uint8Array): string[] {
  const types: string[] = [];
  for (let offset = 8; offset + 8 <= png.length;) {
    const length =
      ((png[offset] ?? 0) << 24) |
      ((png[offset + 1] ?? 0) << 16) |
      ((png[offset + 2] ?? 0) << 8) |
      (png[offset + 3] ?? 0);
    types.push(String.fromCharCode(...png.subarray(offset + 4, offset + 8)));
    offset += 12 + length;
  }
  return types;
}

function riffChunk(type: string, data: readonly number[]): number[] {
  return [...ascii(type), ...u32le(data.length), ...data, ...(data.length % 2 === 1 ? [0] : [])];
}

/** An extended WebP: VP8X (flags), ICC profile, image data, then EXIF and XMP chunks. */
export function forgedWebp(withMetadata = true): Uint8Array<ArrayBuffer> {
  const flags = 0x20 | 0x10 | (withMetadata ? 0x08 | 0x04 : 0);
  const body = [
    ...ascii('WEBP'),
    ...riffChunk('VP8X', [flags, 0, 0, 0, 1, 0, 0, 2, 0, 0]),
    ...riffChunk('ICCP', [1, 2, 3, 4]),
    ...riffChunk('VP8L', [0x2f, 1, 2, 3, 4]),
    ...(withMetadata
      ? [...riffChunk('EXIF', exifTiff()), ...riffChunk('XMP ', ascii('<x:xmpmeta/>'))]
      : []),
  ];
  return concat(ascii('RIFF'), u32le(body.length), body);
}

/** The chunk types of a WebP, in order. */
export function webpChunks(webp: Uint8Array): string[] {
  const view = new DataView(webp.buffer, webp.byteOffset, webp.byteLength);
  const types: string[] = [];
  for (let offset = 12; offset + 8 <= webp.length;) {
    const length = view.getUint32(offset + 4, true);
    types.push(String.fromCharCode(...webp.subarray(offset, offset + 4)));
    offset += 8 + length + (length % 2);
  }
  return types;
}

/** The markers of the segments of a JPEG before its image data, in order. */
export function jpegMarkers(jpeg: Uint8Array): number[] {
  const markers: number[] = [];
  for (let offset = 2; offset + 4 <= jpeg.length && jpeg[offset] === 0xff;) {
    const marker = jpeg[offset + 1] ?? 0;
    markers.push(marker);
    if (marker === 0xda) {
      break;
    }
    offset += 2 + (((jpeg[offset + 2] ?? 0) << 8) | (jpeg[offset + 3] ?? 0));
  }
  return markers;
}

/** Whether `needle` appears in `bytes`. */
export function contains(bytes: Uint8Array, needle: string): boolean {
  const pattern = ascii(needle);
  for (let offset = 0; offset + pattern.length <= bytes.length; offset += 1) {
    if (pattern.every((byte, index) => bytes[offset + index] === byte)) {
      return true;
    }
  }
  return false;
}

/** A PNG with the chunks given, each with its own data, between its header and its image data. */
export function pngWith(
  chunks: readonly (readonly [string, readonly number[]])[],
): Uint8Array<ArrayBuffer> {
  return concat(
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    pngChunk('IHDR', [...u32be(2), ...u32be(3), 8, 6, 0, 0, 0]),
    ...chunks.map(([type, data]) => pngChunk(type, data)),
    pngChunk('IDAT', [1, 2, 3]),
    pngChunk('IEND', []),
  );
}

/** A WebP made of the chunks given, each with its own data. */
export function webpWith(
  chunks: readonly (readonly [string, readonly number[]])[],
): Uint8Array<ArrayBuffer> {
  const body = [...ascii('WEBP'), ...chunks.flatMap(([type, data]) => riffChunk(type, data))];
  return concat(ascii('RIFF'), u32le(body.length), body);
}

/** A 1 × 1 GIF with a global palette and the number of frames given, each after a GCE. */
export function forgedGif(frames: number): Uint8Array<ArrayBuffer> {
  const frame = [
    ...[0x21, 0xf9, 4, 0, 10, 0, 0, 0], // Graphic control extension: delay, then its end.
    ...[0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0], // Image descriptor, no local palette.
    ...[2, 2, 0x4c, 0x01, 0], // LZW minimum size, one data sub-block, end.
  ];
  return concat(
    ascii('GIF89a'),
    [1, 0, 1, 0, 0x80, 0, 0], // 1 × 1, global palette of 2 colours.
    [0, 0, 0, 255, 255, 255],
    [0x21, 0xff, 11, ...ascii('NETSCAPE2.0'), 3, 1, 0, 0, 0], // Loop extension.
    ...Array.from({ length: frames }, () => frame),
    [0x3b],
  );
}
