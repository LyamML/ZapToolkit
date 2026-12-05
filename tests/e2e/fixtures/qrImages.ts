import { deflateSync } from 'node:zlib';

import encodeQR from 'qr';

/** A code to draw on a test image: its text, its top-left corner and its pixels per module. */
export interface PlacedCode {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return value >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

/**
 * A grey-on-white PNG holding QR codes made by the `qr` library: the test images are built
 * by the tests, with no personal data and no binary file to keep (spec § 6).
 */
export function qrImage(width: number, height: number, codes: readonly PlacedCode[]): Buffer {
  const rgb = new Uint8Array(width * height * 3).fill(0xf4);
  for (const { text, x, y, scale } of codes) {
    const modules = encodeQR(text, 'raw', { ecc: 'medium', border: 4 });
    modules.forEach((row, my) => {
      row.forEach((dark, mx) => {
        for (let dy = 0; dy < scale; dy += 1) {
          for (let dx = 0; dx < scale; dx += 1) {
            const px = x + mx * scale + dx;
            const py = y + my * scale + dy;
            if (px < width && py < height) {
              rgb.fill(dark ? 0x1c : 0xff, (py * width + px) * 3, (py * width + px) * 3 + 3);
            }
          }
        }
      });
    });
  }
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let row = 0; row < height; row += 1) {
    rows[row * (width * 3 + 1)] = 0; // No filter.
    rows.set(rgb.subarray(row * width * 3, (row + 1) * width * 3), row * (width * 3 + 1) + 1);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8 bits, RGB.
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', new Uint8Array()),
  ]);
}
