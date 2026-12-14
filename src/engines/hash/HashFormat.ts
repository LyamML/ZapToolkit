import { decodeBase64Url, encodeBase64Url } from '../jwt/Base64Url';
import { ALGORITHM_INFO, HASH_ALGORITHMS, type HashAlgorithm, type HashResults } from './Hashes';

export type HashFormat = 'hex' | 'hex-upper' | 'base64';

export const HASH_FORMATS: readonly HashFormat[] = ['hex', 'hex-upper', 'base64'];

export function toHex(bytes: Uint8Array): string {
  let text = '';
  for (const byte of bytes) text += byte.toString(16).padStart(2, '0');
  return text;
}

/** Base 64 with + / and padding, as checksum files and SRI write it. */
export function toBase64(bytes: Uint8Array): string {
  const url = encodeBase64Url(bytes).replaceAll('-', '+').replaceAll('_', '/');
  return url.padEnd(Math.ceil(url.length / 4) * 4, '=');
}

export function formatHash(bytes: Uint8Array, format: HashFormat): string {
  switch (format) {
    case 'hex':
      return toHex(bytes);
    case 'hex-upper':
      return toHex(bytes).toUpperCase();
    case 'base64':
      return toBase64(bytes);
  }
}

/** The Subresource Integrity value of a SHA-256, 384 or 512, for a `<script integrity>`. */
export function sriOf(algorithm: HashAlgorithm, bytes: Uint8Array): string | undefined {
  return algorithm === 'sha256' || algorithm === 'sha384' || algorithm === 'sha512'
    ? `${algorithm}-${toBase64(bytes)}`
    : undefined;
}

/** An expected hash, read from what was pasted. */
export interface ExpectedHash {
  /** The text read as bytes: as hex when it is hex, as Base64 otherwise. */
  readonly readings: readonly Uint8Array[];
  /** The algorithm the text names (« sha256: », « SHA256 (file) = », « sha384- »), if any. */
  readonly named?: HashAlgorithm;
}

const NAMES: readonly [RegExp, HashAlgorithm][] = [
  [/^md-?5$/i, 'md5'],
  [/^sha-?1$/i, 'sha1'],
  [/^sha-?256$/i, 'sha256'],
  [/^sha-?384$/i, 'sha384'],
  [/^sha-?512$/i, 'sha512'],
  [/^crc-?32$/i, 'crc32'],
];

function algorithmNamed(name: string): HashAlgorithm | undefined {
  return NAMES.find(([pattern]) => pattern.test(name))?.[1];
}

function fromHex(text: string): Uint8Array | undefined {
  if (text.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(text)) return undefined;
  return Uint8Array.from({ length: text.length / 2 }, (_, i) =>
    Number.parseInt(text.slice(i * 2, i * 2 + 2), 16),
  );
}

/** The sizes a hash of this tool can have, in bytes. */
const SIZES = new Set(HASH_ALGORITHMS.map((algorithm) => ALGORITHM_INFO[algorithm].bits / 8));

/**
 * Reads a hash as people paste it: bare hex or Base64, a `sha256sum` line (the hash, then the
 * file name), a BSD line (`SHA256 (file) = …`), `sha256:…` or an SRI value (`sha384-…`).
 * Undefined when it is no hash of a size this tool gives.
 */
export function readExpected(input: string): ExpectedHash | undefined {
  let text = input.trim();
  let named: HashAlgorithm | undefined;
  const bsd = /^([\w-]+)\s*\(.*\)\s*=\s*(\S+)$/s.exec(text);
  if (bsd !== null) {
    named = algorithmNamed(bsd[1] ?? '');
    text = bsd[2] ?? '';
  } else {
    // The hash of a `sha256sum` line comes first, the file name after it.
    text = text.split(/\s+/)[0] ?? '';
    const prefixed = /^(md-?5|sha-?(?:1|256|384|512)|crc-?32)[:-](.+)$/i.exec(text);
    if (prefixed !== null) {
      named = algorithmNamed(prefixed[1] ?? '');
      text = prefixed[2] ?? '';
    }
  }
  // Hex wins: 64 hex digits also read as 48 bytes of Base64, the size of a SHA-384.
  const hex = fromHex(text);
  const readings = (hex === undefined ? [decodeBase64Url(text)] : [hex]).filter(
    (bytes): bytes is Uint8Array => bytes !== undefined && SIZES.has(bytes.length),
  );
  if (readings.length === 0) return undefined;
  return named === undefined ? { readings } : { readings, named };
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

/** The algorithm whose result is the expected hash, or undefined when none is. */
export function matchOf(expected: ExpectedHash, results: HashResults): HashAlgorithm | undefined {
  return HASH_ALGORITHMS.find((algorithm) => {
    const result = results[algorithm];
    return (
      result !== undefined &&
      (expected.named === undefined || expected.named === algorithm) &&
      expected.readings.some((reading) => sameBytes(reading, result))
    );
  });
}

/** The algorithms whose hashes have the size of the expected one: those it may be. */
export function candidatesOf(expected: ExpectedHash): readonly HashAlgorithm[] {
  if (expected.named !== undefined) return [expected.named];
  const sizes = new Set(expected.readings.map((reading) => reading.length * 8));
  return HASH_ALGORITHMS.filter((algorithm) => sizes.has(ALGORITHM_INFO[algorithm].bits));
}
