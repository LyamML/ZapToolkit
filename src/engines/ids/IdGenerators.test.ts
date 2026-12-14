import { ConstantSource, ScriptedSource, chiSquared } from '../random/testing';
import { CryptoRandomSource } from '../random/CryptoRandomSource';
import { UniformPicker } from '../random/UniformPicker';
import { idsBeforeCollision } from './Collision';
import {
  NANOID_ALPHABETS,
  NanoIdGenerator,
  alphabetOf,
  cleanAlphabet,
  nanoIdBits,
  nanoIdIssues,
  DEFAULT_NANOID_OPTIONS,
} from './NanoId';
import { randomBigInt, randomBytes } from './RandomBits';
import { MAX_TIME, TimeOrderedClock } from './TimeOrderedClock';
import { CROCKFORD, UlidGenerator, timeOfUlid } from './Ulid';
import {
  STANDARD_UUID_FORMAT,
  UuidV4Generator,
  UuidV7Generator,
  formatUuid,
  timeOfUuidV7,
} from './Uuid';

const crypto = (): CryptoRandomSource =>
  new CryptoRandomSource((array) => globalThis.crypto.getRandomValues(array));

describe('randomBytes', () => {
  it('takes four bytes from each 32-bit value, low byte first', () => {
    const bytes = randomBytes(new ScriptedSource([0x04030201, 0x0000_0605]), 6);
    expect([...bytes]).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

describe('randomBigInt', () => {
  it('keeps the top bits of the words it draws', () => {
    expect(randomBigInt(new ScriptedSource([0xffffffff]), 12)).toBe(0xfffn);
    expect(randomBigInt(new ScriptedSource([0x80000000, 0, 0]), 74)).toBe(1n << 73n);
  });
});

describe('UUID v4', () => {
  it('sets the version and the variant, and keeps the other bits random', () => {
    const id = formatUuid(new UuidV4Generator(new ConstantSource(0xffffffff)).next());
    expect(id).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
    const zero = formatUuid(new UuidV4Generator(new ConstantSource(0)).next());
    expect(zero).toBe('00000000-0000-4000-8000-000000000000');
  });

  it('matches the RFC 9562 layout, and never repeats in 10,000 draws', () => {
    const generator = new UuidV4Generator(crypto());
    const seen = new Set<string>();
    for (let i = 0; i < 10_000; i++) {
      const id = formatUuid(generator.next());
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      seen.add(id);
    }
    expect(seen.size).toBe(10_000);
  });
});

describe('formatUuid', () => {
  const bytes = Uint8Array.from({ length: 16 }, (_, i) => i * 17);

  it('writes the standard form by default', () => {
    expect(formatUuid(bytes)).toBe('00112233-4455-6677-8899-aabbccddeeff');
    expect(formatUuid(bytes, STANDARD_UUID_FORMAT)).toBe('00112233-4455-6677-8899-aabbccddeeff');
  });

  it('writes capitals, no hyphens, braces', () => {
    expect(formatUuid(bytes, { uppercase: true, hyphens: false, braces: true })).toBe(
      '{00112233445566778899AABBCCDDEEFF}',
    );
  });
});

describe('UUID v7', () => {
  it('writes the time on 48 bits, then the version and the variant', () => {
    // 2026-12-14T10:00:00.000Z
    const now = Date.UTC(2026, 11, 14, 10);
    const id = formatUuid(new UuidV7Generator(new ConstantSource(0)).next(now));
    expect(id).toBe(
      `${now
        .toString(16)
        .padStart(12, '0')
        .replace(/^(.{8})/, '$1-')}-7000-8000-000000000000`,
    );
    expect(timeOfUuidV7(id)).toBe(now);
  });

  it('fills rand_a and rand_b with the 74 random bits', () => {
    const id = formatUuid(new UuidV7Generator(new ConstantSource(0xffffffff)).next(0));
    expect(id).toBe('00000000-0000-7fff-bfff-ffffffffffff');
  });

  it('sorts in the order made, even within one millisecond', () => {
    const generator = new UuidV7Generator(crypto());
    const ids = Array.from({ length: 1000 }, () => formatUuid(generator.next(1_765_700_000_000)));
    expect([...ids].sort()).toEqual(ids);
    expect(new Set(ids).size).toBe(1000);
  });

  it('reads back the time of a v7 only', () => {
    expect(timeOfUuidV7('{01936A5C-0E00-7ABC-9DEF-0123456789AB}')).toBe(0x01936a5c0e00);
    expect(timeOfUuidV7('01936a5c0e007abc9def0123456789ab')).toBe(0x01936a5c0e00);
    expect(timeOfUuidV7('01936a5c-0e00-4abc-9def-0123456789ab')).toBeUndefined();
    expect(timeOfUuidV7('01936a5c-0e00-7abc-cdef-0123456789ab')).toBeUndefined();
    expect(timeOfUuidV7('not a uuid')).toBeUndefined();
  });
});

describe('TimeOrderedClock', () => {
  it('draws fresh bits at each new millisecond', () => {
    const clock = new TimeOrderedClock(new ScriptedSource([5, 9]), 32);
    expect(clock.next(10)).toEqual({ time: 10, random: 5n });
    expect(clock.next(11)).toEqual({ time: 11, random: 9n });
  });

  it('adds one within the same millisecond, and when the clock goes back', () => {
    const clock = new TimeOrderedClock(new ScriptedSource([5]), 32);
    clock.next(10);
    expect(clock.next(10)).toEqual({ time: 10, random: 6n });
    expect(clock.next(3)).toEqual({ time: 10, random: 7n });
  });

  it('moves on one millisecond when the random part is full', () => {
    const clock = new TimeOrderedClock(new ScriptedSource([0xffffffff, 4]), 32);
    clock.next(10);
    expect(clock.next(10)).toEqual({ time: 11, random: 4n });
  });

  it('keeps the time within 48 bits', () => {
    const clock = new TimeOrderedClock(new ConstantSource(0), 8);
    expect(clock.next(-5).time).toBe(0);
    expect(clock.next(2 ** 50).time).toBe(MAX_TIME);
  });
});

describe('ULID', () => {
  it('writes 10 characters of time and 16 of randomness in Crockford base 32', () => {
    const ulid = new UlidGenerator(new ConstantSource(0)).next(1_469_918_176_385);
    // The time of the spec's example, 01ARYZ6S41.
    expect(ulid).toBe('01ARYZ6S410000000000000000');
    expect(new UlidGenerator(new ConstantSource(0xffffffff)).next(0)).toBe(
      '0000000000ZZZZZZZZZZZZZZZZ',
    );
  });

  it('sorts in the order made, and reads back its time', () => {
    const generator = new UlidGenerator(crypto());
    const ids = Array.from({ length: 1000 }, () => generator.next(1_765_700_000_000));
    expect([...ids].sort()).toEqual(ids);
    expect(new Set(ids).size).toBe(1000);
    for (const id of ids) {
      expect(id).toMatch(new RegExp(`^[${CROCKFORD}]{26}$`));
      expect(timeOfUlid(id)).toBe(1_765_700_000_000);
    }
  });

  it('reads lowercase and the letters Crockford maps to digits', () => {
    expect(timeOfUlid('01aryz6s41tsv4rrffq69g5fav')).toBe(1_469_918_176_385);
    expect(timeOfUlid('O1ARYZ6S41TSV4RRFFQ69G5FAV')).toBe(1_469_918_176_385);
    expect(timeOfUlid('01ARYZ6S41TSV4RRFFQ69G5FA')).toBeUndefined();
    expect(timeOfUlid('01ARYZ6S41TSV4RRFFQ69G5FAU')).toBeUndefined();
    expect(timeOfUlid('8ZZZZZZZZZ0000000000000000')).toBeUndefined();
  });
});

describe('Nano ID', () => {
  it('offers alphabets of distinct characters, 64 for the default one', () => {
    for (const alphabet of Object.values(NANOID_ALPHABETS)) {
      expect(new Set(alphabet).size).toBe(alphabet.length);
    }
    expect(NANOID_ALPHABETS['url-safe']).toHaveLength(64);
    expect(Array.from(NANOID_ALPHABETS['url-safe']).sort().join('')).toBe(
      '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz',
    );
  });

  it('makes IDs of the length asked, from the alphabet only', () => {
    const generator = new NanoIdGenerator(new UniformPicker(crypto()));
    for (let i = 0; i < 500; i++) {
      expect(generator.next(DEFAULT_NANOID_OPTIONS)).toMatch(/^[A-Za-z0-9_-]{21}$/);
    }
    const hex = generator.next({ length: 40, alphabet: 'hex', custom: '' });
    expect(hex).toMatch(/^[0-9a-f]{40}$/);
  });

  it('draws each character of an odd-sized alphabet with the same chance', () => {
    const generator = new NanoIdGenerator(new UniformPicker(crypto()));
    const options = { length: 30_000, alphabet: 'custom', custom: 'abcdefg' } as const;
    const counts = new Map<string, number>();
    for (const char of generator.next(options)) counts.set(char, (counts.get(char) ?? 0) + 1);
    // 6 degrees of freedom: 22.46 is the 0.1 % critical value.
    expect(chiSquared([...counts.values()])).toBeLessThan(22.46);
  });

  it('cleans a custom alphabet: once each, no space nor invisible sign', () => {
    expect(cleanAlphabet('a b\tc​a­e😀é')).toEqual(['a', 'b', 'c', 'e', '😀', 'é']);
    expect(
      cleanAlphabet(
        'x'.repeat(10) + String.fromCodePoint(...Array.from({ length: 300 }, (_, i) => 0x4e00 + i)),
      ),
    ).toHaveLength(256);
  });

  it('refuses an alphabet of fewer than two characters', () => {
    const options = { length: 10, alphabet: 'custom', custom: 'aaa' } as const;
    expect(nanoIdIssues(options)).toEqual(['alphabet-too-small']);
    expect(nanoIdBits(options)).toBe(0);
    expect(() => new NanoIdGenerator(new UniformPicker(crypto())).next(options)).toThrow(
      RangeError,
    );
    expect(nanoIdIssues(DEFAULT_NANOID_OPTIONS)).toEqual([]);
    expect(alphabetOf({ ...options, custom: 'ab' })).toEqual(['a', 'b']);
  });

  it('counts its bits: 126 for 21 characters of 64', () => {
    expect(nanoIdBits(DEFAULT_NANOID_OPTIONS)).toBe(126);
    expect(nanoIdBits({ length: 8, alphabet: 'numbers', custom: '' })).toBeCloseTo(26.58, 2);
  });
});

describe('idsBeforeCollision', () => {
  it('follows the birthday bound', () => {
    // 122 bits: about 3.26 × 10^17 UUIDs before a 1 % chance of a duplicate.
    expect(idsBeforeCollision(122)).toBeCloseTo(3.26e17, -16);
    expect(idsBeforeCollision(32)).toBeCloseTo(9291, -1);
    expect(Number.isFinite(idsBeforeCollision(1024))).toBe(true);
    expect(idsBeforeCollision(0)).toBe(1);
  });
});
