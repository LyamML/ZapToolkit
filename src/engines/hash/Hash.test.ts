import { Crc32 } from './Crc32';
import { Hasher, HashError, CHUNK_BYTES, hmacMd5, HASH_ALGORITHMS } from './Hashes';
import {
  candidatesOf,
  formatHash,
  matchOf,
  readExpected,
  sriOf,
  toBase64,
  toHex,
} from './HashFormat';
import { Md5, md5 } from './Md5';

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);
const hex = (bytes: Uint8Array | undefined): string => (bytes === undefined ? '' : toHex(bytes));
const subtle = globalThis.crypto.subtle;
const hasher = new Hasher(subtle);
const FOX = 'The quick brown fox jumps over the lazy dog';

describe('MD5', () => {
  it.each([
    ['', 'd41d8cd98f00b204e9800998ecf8427e'],
    ['a', '0cc175b9c0f1b6a831c399e269772661'],
    ['abc', '900150983cd24fb0d6963f7d28e17f72'],
    [FOX, '9e107d9d372bb6826bd81d3542a419d6'],
    [
      '12345678901234567890123456789012345678901234567890123456789012345678901234567890',
      '57edf4a22be3c955ac49da2e2107b67a',
    ],
  ])('hashes %j as RFC 1321 says', (text, expected) => {
    expect(hex(md5(utf8(text)))).toBe(expected);
  });

  it('gives the same hash fed in pieces of any size, across blocks and the padding', () => {
    const bytes = Uint8Array.from({ length: 1000 }, (_, i) => (i * 7) % 256);
    const whole = hex(md5(bytes));
    for (const size of [1, 3, 55, 56, 63, 64, 65, 200]) {
      const hash = new Md5();
      for (let at = 0; at < bytes.length; at += size) hash.update(bytes.subarray(at, at + size));
      expect(hex(hash.digest()), `pieces of ${String(size)}`).toBe(whole);
    }
  });

  it('hashes a million « a »', () => {
    expect(hex(md5(new Uint8Array(1_000_000).fill(0x61)))).toBe('7707d6ae4e027c70eea2a935c2296f21');
  });

  it('refuses bytes after its digest', () => {
    const hash = new Md5();
    hash.digest();
    expect(() => hash.update(utf8('a'))).toThrow();
    expect(() => hash.digest()).toThrow();
  });

  it('makes the HMAC of RFC 2104', () => {
    expect(hex(hmacMd5(utf8('Jefe'), utf8('what do ya want for nothing?')))).toBe(
      '750c783e6ab0b503eaa86e310a5db738',
    );
    // A key longer than a block is hashed first (RFC 2202, test 6).
    expect(
      hex(
        hmacMd5(
          new Uint8Array(80).fill(0xaa),
          utf8('Test Using Larger Than Block-Size Key - Hash Key First'),
        ),
      ),
    ).toBe('6b1ab7fe4bd7bf8f0b62e6ce61b9d0cd');
  });
});

describe('CRC-32', () => {
  it('gives the check value of the IEEE polynomial, and 0 for nothing', () => {
    expect(hex(new Crc32().update(utf8('123456789')).digest())).toBe('cbf43926');
    expect(hex(new Crc32().digest())).toBe('00000000');
    expect(hex(new Crc32().update(utf8('1234')).update(utf8('56789')).digest())).toBe('cbf43926');
  });
});

describe('Hasher', () => {
  it('gives every hash of a text at once', async () => {
    const results = await hasher.hash(utf8('abc'), { algorithms: HASH_ALGORITHMS });
    expect(hex(results.md5)).toBe('900150983cd24fb0d6963f7d28e17f72');
    expect(hex(results.sha1)).toBe('a9993e364706816aba3e25717850c26c9cd0d89d');
    expect(hex(results.sha256)).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(hex(results.sha384)).toHaveLength(96);
    expect(hex(results.sha512)).toMatch(/^ddaf35a193617aba/);
    expect(hex(results.crc32)).toBe('352441c2');
  });

  it('reads a file in pieces, says how far it is, and gives the same hashes', async () => {
    const bytes = Uint8Array.from({ length: CHUNK_BYTES * 2 + 5 }, (_, i) => i % 251);
    const shares: number[] = [];
    const fromFile = await hasher.hash(new Blob([bytes]), {
      algorithms: ['md5', 'sha256', 'crc32'],
      onProgress: (share) => shares.push(share),
    });
    const fromBytes = await hasher.hash(bytes, { algorithms: ['md5', 'sha256', 'crc32'] });
    expect(hex(fromFile.md5)).toBe(hex(fromBytes.md5));
    expect(hex(fromFile.sha256)).toBe(hex(fromBytes.sha256));
    expect(hex(fromFile.crc32)).toBe(hex(fromBytes.crc32));
    expect(shares).toHaveLength(3);
    expect(shares.at(-1)).toBe(1);
  }, 30_000);

  it('hashes an empty file', async () => {
    const results = await hasher.hash(new Blob([]), { algorithms: ['sha256', 'md5'] });
    expect(hex(results.sha256)).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
    expect(hex(results.md5)).toBe('d41d8cd98f00b204e9800998ecf8427e');
  });

  it('makes HMACs with a key, and leaves out CRC-32, which has none', async () => {
    const results = await hasher.hash(utf8('what do ya want for nothing?'), {
      algorithms: HASH_ALGORITHMS,
      hmacKey: utf8('Jefe'),
    });
    expect(hex(results.md5)).toBe('750c783e6ab0b503eaa86e310a5db738');
    expect(hex(results.sha256)).toBe(
      '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843',
    );
    expect(results.crc32).toBeUndefined();
  });

  it('computes MD5 and CRC-32 without Web Crypto, and says when SHA needs it', async () => {
    const bare = new Hasher(undefined);
    const results = await bare.hash(utf8('abc'), { algorithms: ['md5', 'crc32'] });
    expect(hex(results.md5)).toBe('900150983cd24fb0d6963f7d28e17f72');
    await expect(bare.hash(utf8('abc'), { algorithms: ['sha256'] })).rejects.toEqual(
      new HashError('no-crypto'),
    );
  });

  it('stops when asked to', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      hasher.hash(utf8('abc'), { algorithms: ['md5'], signal: controller.signal }),
    ).rejects.toEqual(new HashError('aborted'));
  });

  it('refuses an input over 2 GiB before reading it', async () => {
    const huge = { size: 3 * 1024 ** 3 } as Blob;
    Object.setPrototypeOf(huge, Blob.prototype);
    await expect(hasher.hash(huge, { algorithms: ['md5'] })).rejects.toEqual(
      new HashError('too-large'),
    );
  });
});

describe('formats', () => {
  const bytes = Uint8Array.from([0xfb, 0xff, 0x00, 0x10]);

  it('writes a hash in hex, upper-case hex or Base64', () => {
    expect(formatHash(bytes, 'hex')).toBe('fbff0010');
    expect(formatHash(bytes, 'hex-upper')).toBe('FBFF0010');
    expect(formatHash(bytes, 'base64')).toBe('+/8AEA==');
    expect(toBase64(new Uint8Array())).toBe('');
  });

  it('gives the SRI value of the SHA-2 hashes only', async () => {
    const results = await hasher.hash(utf8('alert(1)'), { algorithms: ['sha384', 'md5'] });
    expect(sriOf('sha384', results.sha384 ?? new Uint8Array())).toMatch(/^sha384-[\w+/]{64}$/);
    expect(sriOf('md5', results.md5 ?? new Uint8Array())).toBeUndefined();
  });
});

describe('expected hash', () => {
  let results: Awaited<ReturnType<Hasher['hash']>>;
  beforeAll(async () => {
    results = await hasher.hash(utf8('abc'), { algorithms: HASH_ALGORITHMS });
  });
  const sha256 = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

  it.each([
    sha256,
    sha256.toUpperCase(),
    `  ${sha256}\n`,
    `${sha256}  abc.txt`,
    `${sha256} *abc.txt`,
    `SHA256 (abc.txt) = ${sha256}`,
    `sha256:${sha256}`,
    `SHA-256:${sha256}`,
  ])('finds SHA-256 in %j', (text) => {
    const expected = readExpected(text);
    expect(expected).toBeDefined();
    if (expected !== undefined) expect(matchOf(expected, results)).toBe('sha256');
  });

  it('reads Base64 and SRI values', () => {
    const base64 = toBase64(results.sha384 ?? new Uint8Array());
    for (const text of [base64, `sha384-${base64}`]) {
      const expected = readExpected(text);
      expect(expected && matchOf(expected, results)).toBe('sha384');
    }
  });

  it('reads 64 hex digits as hex, not as 48 bytes of Base64', () => {
    expect(readExpected(sha256)?.readings).toHaveLength(1);
    const expected = readExpected(sha256);
    expect(expected && candidatesOf(expected)).toEqual(['sha256']);
  });

  it('matches only the algorithm a prefix names', () => {
    const expected = readExpected(`sha512:${sha256}`);
    expect(expected && matchOf(expected, results)).toBeUndefined();
    expect(expected && candidatesOf(expected)).toEqual(['sha512']);
  });

  it('says which hashes have the size of one that matches none', () => {
    const expected = readExpected('0'.repeat(32));
    expect(expected && matchOf(expected, results)).toBeUndefined();
    expect(expected && candidatesOf(expected)).toEqual(['md5']);
  });

  it.each(['', 'hello', 'abc123', '0'.repeat(31), 'zz'.repeat(16)])(
    'finds no hash in %j',
    (text) => {
      expect(readExpected(text)).toBeUndefined();
    },
  );
});
