import { BITS, IpAddress, type IpVersion } from './IpAddress';
import { IpError } from './IpError';

export interface SplitResult {
  /** The first subnets, in order. */
  readonly subnets: readonly IpNetwork[];
  /** How many subnets there are in all. */
  readonly total: bigint;
}

/** All the bits of an address of `version`, set. */
function allOnes(version: IpVersion): bigint {
  return (1n << BigInt(BITS[version])) - 1n;
}

/** The mask of a prefix: `prefix` ones on the left. */
function maskOf(version: IpVersion, prefix: number): bigint {
  const host = (1n << BigInt(BITS[version] - prefix)) - 1n;
  return allOnes(version) ^ host;
}

/** The prefix of a mask, or `undefined` when its ones are not all on the left. */
function prefixOfMask(mask: IpAddress): number | undefined {
  const bits = mask.bits;
  for (let prefix = 0; prefix <= bits; prefix += 1) {
    if (maskOf(mask.version, prefix) === mask.value) return prefix;
  }
  return undefined;
}

/**
 * A network: an address and the length of its prefix, as `192.168.1.10/24`. The address is
 * kept as typed; the network, its broadcast and its hosts are computed from it.
 */
export class IpNetwork {
  private constructor(
    /** The address as typed, maybe a host inside the network. */
    readonly address: IpAddress,
    readonly prefix: number,
  ) {}

  static of(address: IpAddress, prefix: number): IpNetwork {
    if (!Number.isInteger(prefix) || prefix < 0 || prefix > address.bits) {
      throw new IpError(
        'invalid-prefix',
        `/${String(prefix)} is not a prefix of ${address.toString()}`,
      );
    }
    return new IpNetwork(address, prefix);
  }

  /**
   * Reads a network as people write it: `10.0.0.1/24`, `10.0.0.1 255.255.255.0`,
   * `10.0.0.1/255.255.255.0`, the wildcard `10.0.0.1 0.0.0.255`, or one address alone
   * (`/32` or `/128`).
   */
  static parse(text: string): IpNetwork {
    const trimmed = text.trim();
    if (trimmed === '') throw new IpError('empty', 'No network');
    const match = /^(\S+?)(?:\s*\/\s*|\s+)(\S*)$/.exec(trimmed);
    if (match === null) {
      const address = IpAddress.parse(trimmed);
      return new IpNetwork(address, address.bits);
    }
    const address = IpAddress.parse(match[1] ?? '');
    const suffix = match[2] ?? '';
    if (/^\d{1,3}$/.test(suffix)) return IpNetwork.of(address, Number(suffix));
    if (!/[.:]/.test(suffix)) {
      throw new IpError('invalid-prefix', `"${suffix}" is not a prefix length`);
    }
    return new IpNetwork(address, prefixOfMaskText(address.version, suffix));
  }

  get version(): IpVersion {
    return this.address.version;
  }

  /** Addresses in the network, network and broadcast included. */
  get size(): bigint {
    return 1n << BigInt(this.address.bits - this.prefix);
  }

  get mask(): IpAddress {
    return IpAddress.of(this.version, maskOf(this.version, this.prefix));
  }

  /** The mask inverted, as Cisco access lists write it. */
  get wildcard(): IpAddress {
    return IpAddress.of(this.version, maskOf(this.version, this.prefix) ^ allOnes(this.version));
  }

  /** The first address. */
  get network(): IpAddress {
    return IpAddress.of(this.version, this.address.value & maskOf(this.version, this.prefix));
  }

  /** The last address. */
  get last(): IpAddress {
    return IpAddress.of(this.version, this.network.value + this.size - 1n);
  }

  /** IPv4 only, and not on point-to-point /31 links nor a single /32 (RFC 3021). */
  get broadcast(): IpAddress | undefined {
    return this.#reservesEnds ? this.last : undefined;
  }

  get firstHost(): IpAddress {
    const network = this.network;
    return this.#reservesEnds ? IpAddress.of(this.version, network.value + 1n) : network;
  }

  get lastHost(): IpAddress {
    const last = this.last;
    return this.#reservesEnds ? IpAddress.of(this.version, last.value - 1n) : last;
  }

  /** Addresses a machine can take: IPv6 has no broadcast, so all of them there. */
  get hostCount(): bigint {
    return this.#reservesEnds ? this.size - 2n : this.size;
  }

  contains(ip: IpAddress): boolean {
    return (
      ip.version === this.version &&
      (ip.value & maskOf(this.version, this.prefix)) === this.network.value
    );
  }

  /**
   * The subnets of length `prefix`, in order: the first `limit` of them, and how many there
   * are in all (2^128 for `::/0` in /128, hence the cap).
   */
  split(prefix: number, limit = Number.POSITIVE_INFINITY): SplitResult {
    if (!Number.isInteger(prefix) || prefix < this.prefix || prefix > this.address.bits) {
      throw new IpError('invalid-split', `/${String(prefix)} does not fit in ${this.toString()}`);
    }
    const total = 1n << BigInt(prefix - this.prefix);
    const step = 1n << BigInt(this.address.bits - prefix);
    const shown = total < BigInt(Math.min(limit, Number.MAX_SAFE_INTEGER)) ? Number(total) : limit;
    const start = this.network.value;
    const subnets = Array.from({ length: shown }, (_, index) =>
      IpNetwork.of(IpAddress.of(this.version, start + BigInt(index) * step), prefix),
    );
    return { subnets, total };
  }

  /** The longest prefix that gives at least `count` subnets. */
  prefixForCount(count: number): number {
    if (!Number.isInteger(count) || count < 1 || BigInt(count) > this.size) {
      throw new IpError('invalid-split', `${this.toString()} cannot hold ${String(count)} subnets`);
    }
    let extra = 0;
    while (1n << BigInt(extra) < BigInt(count)) extra += 1;
    return this.prefix + extra;
  }

  /** `192.168.1.0/24`: the network, not the address typed. */
  toString(): string {
    return `${this.network.toString()}/${String(this.prefix)}`;
  }

  get #reservesEnds(): boolean {
    return this.version === 4 && this.prefix < 31;
  }
}

/** The prefix of a mask or a wildcard written as an address. */
function prefixOfMaskText(version: IpVersion, text: string): number {
  const mask = IpAddress.parse(text);
  if (mask.version !== version) {
    throw new IpError(
      'mixed-versions',
      `${text} is not a mask of an IPv${String(version)} address`,
    );
  }
  const prefix =
    prefixOfMask(mask) ?? prefixOfMask(IpAddress.of(version, mask.value ^ allOnes(version)));
  if (prefix === undefined) throw new IpError('invalid-mask', `${text} is not a mask`);
  return prefix;
}
