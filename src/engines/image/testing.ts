/** Test helpers: image headers built by hand, with no binary file to keep. */

/**
 * The start of a JPEG: SOI, then `metadataBytes` of APP1 blocks (EXIF, XMP… in a real photo),
 * then the frame header that holds the size. Nothing after it: enough for the signature.
 */
export function jpegHeader(
  width: number,
  height: number,
  metadataBytes = 0,
): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array<ArrayBuffer>[] = [Uint8Array.from([0xff, 0xd8])];
  for (let left = metadataBytes; left > 0; left -= 65_533) {
    const length = Math.min(left, 65_533) + 2;
    const block = new Uint8Array(length + 2).fill(0x45);
    block.set([0xff, 0xe1, length >> 8, length & 0xff]);
    parts.push(block);
  }
  parts.push(
    Uint8Array.from([
      0xff,
      0xc0,
      0x00,
      0x11,
      8,
      (height >> 8) & 0xff,
      height & 0xff,
      (width >> 8) & 0xff,
      width & 0xff,
      3,
    ]),
  );
  const file = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    file.set(part, offset);
    offset += part.length;
  }
  return file;
}
