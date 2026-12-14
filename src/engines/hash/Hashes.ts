import { Crc32 } from './Crc32';
import { Md5 } from './Md5';

/** The hashes the tool gives, in the order it shows them. */
export const HASH_ALGORITHMS = ['md5', 'sha1', 'sha256', 'sha384', 'sha512', 'crc32'] as const;

export type HashAlgorithm = (typeof HASH_ALGORITHMS)[number];

export interface AlgorithmInfo {
  readonly label: string;
  /** Size of the hash, in bits. */
  readonly bits: number;
  /** Still fit to protect against someone who wants two inputs with the same hash. */
  readonly secure: boolean;
  /** Its name in Web Crypto; none for those computed here. */
  readonly webCrypto?: string;
  /** Whether an HMAC can be made with it. */
  readonly hmac: boolean;
}

export const ALGORITHM_INFO: Readonly<Record<HashAlgorithm, AlgorithmInfo>> = {
  md5: { label: 'MD5', bits: 128, secure: false, hmac: true },
  sha1: { label: 'SHA-1', bits: 160, secure: false, webCrypto: 'SHA-1', hmac: true },
  sha256: { label: 'SHA-256', bits: 256, secure: true, webCrypto: 'SHA-256', hmac: true },
  sha384: { label: 'SHA-384', bits: 384, secure: true, webCrypto: 'SHA-384', hmac: true },
  sha512: { label: 'SHA-512', bits: 512, secure: true, webCrypto: 'SHA-512', hmac: true },
  crc32: { label: 'CRC-32', bits: 32, secure: false, hmac: false },
};

/** What the hasher needs of Web Crypto. */
export type DigestCrypto = Pick<SubtleCrypto, 'digest' | 'importKey' | 'sign'>;

export type HashResults = Partial<Record<HashAlgorithm, Uint8Array>>;

/** Bytes, read in pieces: a file is not read twice, nor all at once for MD5 and CRC-32. */
export type ByteSource = Uint8Array | Blob;

/** Pieces of 4 MiB: the page stays alive between them. */
export const CHUNK_BYTES = 4 * 1024 * 1024;

/** The largest input, 2 GiB: Web Crypto needs the whole of it in memory for SHA. */
export const MAX_INPUT_BYTES = 2 * 1024 * 1024 * 1024;

const MD5_BLOCK = 64;

function toBuffer(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  return bytes.buffer instanceof ArrayBuffer &&
    bytes.byteOffset === 0 &&
    bytes.byteLength === bytes.buffer.byteLength
    ? (bytes as Uint8Array<ArrayBuffer>)
    : new Uint8Array(bytes);
}

/** HMAC-MD5 (RFC 2104), which Web Crypto does not make. */
export function hmacMd5(key: Uint8Array, message: Uint8Array): Uint8Array {
  const block = new Uint8Array(MD5_BLOCK);
  block.set(key.length > MD5_BLOCK ? new Md5().update(key).digest() : key);
  const inner = block.map((byte) => byte ^ 0x36);
  const outer = block.map((byte) => byte ^ 0x5c);
  const innerHash = new Md5().update(inner).update(message).digest();
  return new Md5().update(outer).update(innerHash).digest();
}

export interface HashOptions {
  readonly algorithms: readonly HashAlgorithm[];
  /** With a key, the HMAC of each algorithm that has one, instead of its hash. */
  readonly hmacKey?: Uint8Array;
  /** Told the share read so far, from 0 to 1, between pieces. */
  readonly onProgress?: (share: number) => void;
  /** Stops the work between two pieces. */
  readonly signal?: AbortSignal;
}

export class HashError extends Error {
  constructor(readonly reason: 'too-large' | 'no-crypto' | 'aborted') {
    super(reason);
    this.name = 'HashError';
  }
}

/**
 * Computes several hashes of bytes or of a file. MD5 and CRC-32 are computed here, piece by
 * piece; the SHA family by Web Crypto, on the whole input. Without Web Crypto, only those
 * computed here come back, unless one of the others is asked for: then `no-crypto`.
 */
export class Hasher {
  constructor(private readonly subtle: DigestCrypto | undefined) {}

  async hash(source: ByteSource, options: HashOptions): Promise<HashResults> {
    const size = source instanceof Blob ? source.size : source.length;
    if (size > MAX_INPUT_BYTES) throw new HashError('too-large');
    const key = options.hmacKey;
    const wanted = options.algorithms.filter(
      (algorithm) => key === undefined || ALGORITHM_INFO[algorithm].hmac,
    );
    const needsCrypto = wanted.some((algorithm) => ALGORITHM_INFO[algorithm].webCrypto);
    const subtle = this.subtle;
    if (needsCrypto && subtle === undefined) throw new HashError('no-crypto');

    const md5 = wanted.includes('md5') && key === undefined ? new Md5() : undefined;
    const crc = wanted.includes('crc32') ? new Crc32() : undefined;
    // The SHA family, and HMAC-MD5, need the whole input: it is kept as it is read.
    const keepAll = needsCrypto || (key !== undefined && wanted.includes('md5'));
    const whole = keepAll ? new Uint8Array(size) : undefined;

    let read = 0;
    for await (const piece of pieces(source)) {
      if (options.signal?.aborted) throw new HashError('aborted');
      md5?.update(piece);
      crc?.update(piece);
      whole?.set(piece, read);
      read += piece.length;
      options.onProgress?.(size === 0 ? 1 : read / size);
    }

    const results: HashResults = {};
    if (md5 !== undefined) results.md5 = md5.digest();
    if (crc !== undefined) results.crc32 = crc.digest();
    if (key !== undefined && wanted.includes('md5') && whole !== undefined) {
      results.md5 = hmacMd5(key, whole);
    }
    if (subtle !== undefined && whole !== undefined) {
      await Promise.all(
        wanted.map(async (algorithm) => {
          const name = ALGORITHM_INFO[algorithm].webCrypto;
          if (name === undefined) return;
          results[algorithm] = new Uint8Array(
            key === undefined
              ? await subtle.digest(name, whole)
              : await subtle.sign(
                  'HMAC',
                  await subtle.importKey(
                    'raw',
                    toBuffer(key),
                    { name: 'HMAC', hash: name },
                    false,
                    ['sign'],
                  ),
                  whole,
                ),
          );
        }),
      );
    }
    if (options.signal?.aborted) throw new HashError('aborted');
    return results;
  }
}

async function* pieces(source: ByteSource): AsyncGenerator<Uint8Array> {
  if (!(source instanceof Blob)) {
    for (let offset = 0; offset < source.length; offset += CHUNK_BYTES) {
      yield source.subarray(offset, offset + CHUNK_BYTES);
    }
    return;
  }
  for (let offset = 0; offset < source.size; offset += CHUNK_BYTES) {
    yield new Uint8Array(await source.slice(offset, offset + CHUNK_BYTES).arrayBuffer());
  }
}
