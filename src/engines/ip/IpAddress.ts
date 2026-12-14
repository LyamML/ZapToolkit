import { IpError } from './IpError';

export type IpVersion = 4 | 6;

/** Bits of an address of each version. */
export const BITS: Readonly<Record<IpVersion, number>> = { 4: 32, 6: 128 };

const IPV4_PART = /^(0|[1-9]\d{0,2})$/;

/**
 * An IPv4 or IPv6 address, held as one unsigned number. A `bigint`, so that the 128 bits of
 * IPv6 compute as exactly as the 32 of IPv4.
 */
export class IpAddress {
  private constructor(
    readonly version: IpVersion,
    readonly value: bigint,
  ) {}

  /** The address of `version` whose number is `value`; out of range is a bug: fail loudly. */
  static of(version: IpVersion, value: bigint): IpAddress {
    if (value < 0n || value >> BigInt(BITS[version]) !== 0n) {
      throw new RangeError(`${String(value)} is not an IPv${String(version)} address`);
    }
    return new IpAddress(version, value);
  }

  /** Reads an address as people write it: `192.168.1.10`, `2001:db8::1`. */
  static parse(text: string): IpAddress {
    const trimmed = text.trim();
    if (trimmed === '') throw new IpError('empty', 'No address');
    if (trimmed.includes(':')) {
      // `[2001:db8::1]` as in a URL.
      const bare = /^\[(.*)\]$/.exec(trimmed)?.[1] ?? trimmed;
      return new IpAddress(6, parseIpv6(bare));
    }
    return new IpAddress(4, parseIpv4(trimmed));
  }

  get bits(): number {
    return BITS[this.version];
  }

  /** `192.168.1.10`, `2001:db8::1` (RFC 5952: lowercase, the longest run of zeros as `::`). */
  toString(): string {
    if (this.version === 4) return ipv4Text(this.value);
    if (this.value >> 32n === 0xffffn) {
      // IPv4-mapped: the IPv4 address stays readable (RFC 5952, section 5).
      return `::ffff:${ipv4Text(this.value & 0xffffffffn)}`;
    }
    return compressed(groupsOf(this.value));
  }

  /** IPv6 in eight groups of four digits; IPv4 as `toString`. */
  toExpanded(): string {
    if (this.version === 4) return ipv4Text(this.value);
    return groupsOf(this.value)
      .map((group) => group.toString(16).padStart(4, '0'))
      .join(':');
  }

  /** The address as one decimal number. */
  toDecimal(): string {
    return this.value.toString();
  }

  /** `0xC0A8010A`: every digit, in capitals after `0x`. */
  toHex(): string {
    return `0x${this.value
      .toString(16)
      .toUpperCase()
      .padStart(this.bits / 4, '0')}`;
  }

  /** Every bit: IPv4 in four dotted octets, IPv6 in eight groups of sixteen. */
  toBinary(): string {
    const digits = this.value.toString(2).padStart(this.bits, '0');
    const size = this.version === 4 ? 8 : 16;
    const groups = digits.match(new RegExp(`.{${String(size)}}`, 'g')) ?? [];
    return groups.join(this.version === 4 ? '.' : ':');
  }

  /** The IPv4-mapped IPv6 address `::ffff:a.b.c.d` (RFC 4291); an IPv6 address stays. */
  toMapped(): IpAddress {
    return this.version === 4 ? new IpAddress(6, (0xffffn << 32n) | this.value) : this;
  }

  /** The IPv4 address inside an IPv4-mapped IPv6 address. */
  mappedIpv4(): IpAddress | undefined {
    return this.version === 6 && this.value >> 32n === 0xffffn
      ? new IpAddress(4, this.value & 0xffffffffn)
      : undefined;
  }

  /** The name of the address in reverse DNS: `in-addr.arpa`, or `ip6.arpa` by nibbles. */
  toReverseDns(): string {
    if (this.version === 4) {
      return `${ipv4Text(this.value).split('.').reverse().join('.')}.in-addr.arpa`;
    }
    const nibbles = this.value.toString(16).padStart(32, '0').split('').reverse();
    return `${nibbles.join('.')}.ip6.arpa`;
  }
}

const IPV6_GROUP = /^[0-9a-f]{1,4}$/i;

/** The number of an IPv6 address: groups of hex digits, `::` once, an IPv4 address at the end. */
function parseIpv6(text: string): bigint {
  const halves = text.split('::');
  if (halves.length > 2) throw invalidIpv6(text);
  const head = splitGroups(halves[0] ?? '', text);
  const tail = halves.length === 2 ? splitGroups(halves[1] ?? '', text) : [];
  // An IPv4 address may only end the address: nothing, not even `::`, after it.
  const last = halves.length === 2 ? tail : head;
  const all = [...head, ...tail];
  const dotted = all.filter((group) => group.includes('.'));
  if (dotted.length > 1 || (dotted.length === 1 && last.at(-1) !== dotted[0])) {
    throw invalidIpv6(text);
  }
  const words: number[] = [];
  const toWords = (groups: readonly string[]): number[] =>
    groups.flatMap((group) => {
      if (group.includes('.')) {
        let v4: bigint;
        try {
          v4 = parseIpv4(group);
        } catch {
          throw invalidIpv6(text);
        }
        return [Number(v4 >> 16n), Number(v4 & 0xffffn)];
      }
      if (!IPV6_GROUP.test(group)) throw invalidIpv6(text);
      return [Number.parseInt(group, 16)];
    });
  const headWords = toWords(head);
  const tailWords = toWords(tail);
  const missing = 8 - headWords.length - tailWords.length;
  if (halves.length === 2 ? missing < 1 : missing !== 0) throw invalidIpv6(text);
  words.push(...headWords, ...Array<number>(missing).fill(0), ...tailWords);
  return words.reduce((value, word) => (value << 16n) | BigInt(word), 0n);
}

/** The groups between colons; an empty side of `::` has none. */
function splitGroups(side: string, text: string): string[] {
  if (side === '') return [];
  const groups = side.split(':');
  if (groups.includes('')) throw invalidIpv6(text);
  return groups;
}

function invalidIpv6(text: string): IpError {
  return new IpError('invalid-ipv6', `"${text}" is not an IPv6 address`);
}

function groupsOf(value: bigint): number[] {
  return Array.from({ length: 8 }, (_, index) =>
    Number((value >> BigInt((7 - index) * 16)) & 0xffffn),
  );
}

/** RFC 5952: the first longest run of two zero groups or more becomes `::`. */
function compressed(groups: readonly number[]): string {
  let bestStart = -1;
  let bestLength = 1;
  for (let start = 0; start < groups.length; start += 1) {
    let length = 0;
    while (groups[start + length] === 0) length += 1;
    if (length > bestLength) {
      bestStart = start;
      bestLength = length;
    }
  }
  const hex = groups.map((group) => group.toString(16));
  if (bestStart === -1) return hex.join(':');
  const before = hex.slice(0, bestStart).join(':');
  const after = hex.slice(bestStart + bestLength).join(':');
  return `${before}::${after}`;
}

/** The number of a dotted IPv4 address: four decimal numbers from 0 to 255, no leading zero. */
function parseIpv4(text: string): bigint {
  const parts = text.split('.');
  if (parts.length !== 4) throw invalidIpv4(text);
  let value = 0n;
  for (const part of parts) {
    if (!IPV4_PART.test(part) || Number(part) > 255) throw invalidIpv4(text);
    value = (value << 8n) | BigInt(part);
  }
  return value;
}

function invalidIpv4(text: string): IpError {
  return new IpError('invalid-ipv4', `"${text}" is not an IPv4 address`);
}

function ipv4Text(value: bigint): string {
  return [24n, 16n, 8n, 0n].map((shift) => String((value >> shift) & 0xffn)).join('.');
}
