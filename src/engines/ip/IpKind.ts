import type { IpAddress } from './IpAddress';
import { IpNetwork } from './IpNetwork';

export type IpKind =
  | 'public'
  | 'private'
  | 'loopback'
  | 'link-local'
  | 'cgnat'
  | 'multicast'
  | 'documentation'
  | 'benchmarking'
  | 'unspecified'
  | 'this-network'
  | 'broadcast'
  | 'reserved'
  | 'ipv4-mapped'
  | 'nat64'
  | 'teredo'
  | '6to4'
  | 'ula';

export interface IpKindInfo {
  readonly kind: IpKind;
  /** The special block the address falls in; none for a public address. */
  readonly block: IpNetwork | undefined;
  /** The document that sets the block aside. */
  readonly rfc: string | undefined;
}

interface Block {
  readonly network: IpNetwork;
  readonly kind: IpKind;
  readonly rfc: string;
}

function blocks(list: readonly (readonly [string, IpKind, string])[]): readonly Block[] {
  return list.map(([text, kind, rfc]) => ({ network: IpNetwork.parse(text), kind, rfc }));
}

/** The special IPv4 blocks of the IANA registry, the narrowest first. */
const IPV4_BLOCKS = blocks([
  ['0.0.0.0/32', 'unspecified', 'RFC 1122'],
  ['0.0.0.0/8', 'this-network', 'RFC 1122'],
  ['10.0.0.0/8', 'private', 'RFC 1918'],
  ['100.64.0.0/10', 'cgnat', 'RFC 6598'],
  ['127.0.0.0/8', 'loopback', 'RFC 1122'],
  ['169.254.0.0/16', 'link-local', 'RFC 3927'],
  ['172.16.0.0/12', 'private', 'RFC 1918'],
  ['192.0.0.0/24', 'reserved', 'RFC 6890'],
  ['192.0.2.0/24', 'documentation', 'RFC 5737'],
  ['192.168.0.0/16', 'private', 'RFC 1918'],
  ['198.18.0.0/15', 'benchmarking', 'RFC 2544'],
  ['198.51.100.0/24', 'documentation', 'RFC 5737'],
  ['203.0.113.0/24', 'documentation', 'RFC 5737'],
  ['224.0.0.0/4', 'multicast', 'RFC 5771'],
  ['255.255.255.255/32', 'broadcast', 'RFC 919'],
  ['240.0.0.0/4', 'reserved', 'RFC 1112'],
]);

/** The special IPv6 blocks of the IANA registry, the narrowest first. */
const IPV6_BLOCKS = blocks([
  ['::/128', 'unspecified', 'RFC 4291'],
  ['::1/128', 'loopback', 'RFC 4291'],
  ['::ffff:0:0/96', 'ipv4-mapped', 'RFC 4291'],
  ['64:ff9b::/96', 'nat64', 'RFC 6052'],
  ['2001:db8::/32', 'documentation', 'RFC 3849'],
  ['3fff::/20', 'documentation', 'RFC 9637'],
  ['2001::/32', 'teredo', 'RFC 4380'],
  ['2002::/16', '6to4', 'RFC 3056'],
  ['fc00::/7', 'ula', 'RFC 4193'],
  ['fe80::/10', 'link-local', 'RFC 4291'],
  ['ff00::/8', 'multicast', 'RFC 4291'],
]);

/** Global unicast: the only IPv6 space handed out on the Internet today. */
const GLOBAL_UNICAST = IpNetwork.parse('2000::/3');

/** What an address is for: private, loopback, documentation… or public. */
export function ipKindOf(ip: IpAddress): IpKindInfo {
  const list = ip.version === 4 ? IPV4_BLOCKS : IPV6_BLOCKS;
  const found = list.find((block) => block.network.contains(ip));
  if (found !== undefined) {
    return { kind: found.kind, block: found.network, rfc: found.rfc };
  }
  const kind = ip.version === 6 && !GLOBAL_UNICAST.contains(ip) ? 'reserved' : 'public';
  return { kind, block: undefined, rfc: undefined };
}

/** The class of an IPv4 address before CIDR (RFC 791), by its first bits. */
export function ipv4ClassOf(ip: IpAddress): 'A' | 'B' | 'C' | 'D' | 'E' | undefined {
  if (ip.version !== 4) return undefined;
  const first = Number(ip.value >> 24n);
  if (first < 128) return 'A';
  if (first < 192) return 'B';
  if (first < 224) return 'C';
  if (first < 240) return 'D';
  return 'E';
}
