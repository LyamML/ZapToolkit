import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { IP_PRESETS, type IpMode, type IpPreset } from './IpSession';

/** An alias whose preset is a mode of the tool, checked by the compiler. */
export type IpAlias = ToolAlias & { readonly preset: IpPreset };

/** The entry points of the tool: one page, five modes, and IPv6 (D-025). */
export const IP_ALIASES = [
  {
    slug: 'subnet-calculator',
    path: '/developer/ip',
    title: { en: 'Subnet calculator', fr: 'Calculateur de sous-réseau' },
    description: {
      en: 'Network, broadcast, hosts and mask of an IPv4 or IPv6 address and its prefix.',
      fr: 'Réseau, broadcast, hôtes et masque d’une adresse IPv4 ou IPv6 et de son préfixe.',
    },
    preset: 'subnet',
    keywords: [
      'ip calculator',
      'calculateur ip',
      'cidr',
      'netmask',
      'subnet mask',
      'masque de sous-réseau',
      'broadcast',
      'wildcard',
      'ipv4',
    ],
  },
  {
    slug: 'ipv6-calculator',
    path: '/developer/ip/ipv6',
    title: { en: 'IPv6 calculator', fr: 'Calculateur IPv6' },
    description: {
      en: 'The network, the range and the size of an IPv6 prefix, in compressed form.',
      fr: 'Le réseau, la plage et la taille d’un préfixe IPv6, en forme compressée.',
    },
    preset: 'ipv6',
    keywords: ['ipv6 subnet', 'ipv6 prefix', 'préfixe ipv6', '/64', 'ula'],
  },
  {
    slug: 'cidr-splitter',
    path: '/developer/ip/split',
    title: { en: 'CIDR splitter', fr: 'Découpeur CIDR' },
    description: {
      en: 'Split a network into a number of subnets, or into subnets of a given size.',
      fr: 'Découper un réseau en un nombre de sous-réseaux, ou en sous-réseaux d’une taille donnée.',
    },
    preset: 'split',
    keywords: ['subnetting', 'split subnet', 'découper réseau', 'vlsm'],
  },
  {
    slug: 'ip-range-to-cidr',
    path: '/developer/ip/range-to-cidr',
    title: { en: 'IP range to CIDR', fr: 'Plage IP en CIDR' },
    description: {
      en: 'The fewest CIDR blocks that cover a range of addresses.',
      fr: 'Le moins de blocs CIDR possible pour couvrir une plage d’adresses.',
    },
    preset: 'range',
    keywords: ['range to cidr', 'plage ip', 'cidr list', 'firewall'],
  },
  {
    slug: 'ip-converter',
    path: '/developer/ip/converter',
    title: { en: 'IP address converter', fr: 'Convertisseur d’adresse IP' },
    description: {
      en: 'An address in decimal, hexadecimal, binary, IPv6 and reverse DNS.',
      fr: 'Une adresse en décimal, hexadécimal, binaire, IPv6 et DNS inverse.',
    },
    preset: 'convert',
    keywords: ['ip to decimal', 'ip to binary', 'ip to hex', 'reverse dns', 'ptr', 'in-addr.arpa'],
  },
  {
    slug: 'ip-in-subnet',
    path: '/developer/ip/contains',
    title: { en: 'Is this IP in this network?', fr: 'Cette IP est-elle dans ce réseau\u00a0?' },
    description: {
      en: 'Check whether an address belongs to a network or a CIDR range.',
      fr: 'Vérifier si une adresse appartient à un réseau ou à une plage CIDR.',
    },
    preset: 'contains',
    keywords: ['ip in range', 'ip in subnet', 'cidr match', 'adresse dans réseau'],
  },
] as const satisfies readonly IpAlias[];

/** The preset of an alias. An unknown name is a bug in the tool definition: fail loudly. */
export function presetOf(preset: string): IpPreset {
  if (!(IP_PRESETS as readonly string[]).includes(preset)) {
    throw new RangeError(`Unknown IP calculator preset "${preset}"`);
  }
  return preset as IpPreset;
}

/** The address of each mode, for the address to follow the tabs. */
export function pathOf(mode: IpMode): string {
  return IP_ALIASES.find((alias) => alias.preset === mode)?.path ?? IP_ALIASES[0].path;
}
