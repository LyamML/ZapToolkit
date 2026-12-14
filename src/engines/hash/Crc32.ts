/**
 * CRC-32 (IEEE 802.3, the one of ZIP, PNG and gzip), fed in pieces. A checksum against
 * accidents, not a hash against people: anyone can make two files with the same CRC-32.
 */

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return c >>> 0;
});

export class Crc32 {
  #crc = 0xffffffff;

  update(bytes: Uint8Array): this {
    let crc = this.#crc;
    for (const byte of bytes) {
      crc = (TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
    }
    this.#crc = crc;
    return this;
  }

  /** The 4 bytes of the checksum, most significant first, as `crc32` tools write it. */
  digest(): Uint8Array {
    const value = (this.#crc ^ 0xffffffff) >>> 0;
    const out = new Uint8Array(4);
    new DataView(out.buffer).setUint32(0, value);
    return out;
  }
}
