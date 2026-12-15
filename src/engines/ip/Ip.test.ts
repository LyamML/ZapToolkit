import { IpAddress } from './IpAddress';
import { IpError } from './IpError';
import { IpNetwork } from './IpNetwork';
import { ipKindOf, ipv4ClassOf } from './IpKind';
import { rangeToCidrs } from './IpRange';
import { parseAnyForm } from './IpConverter';

function codeOf(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    if (error instanceof IpError) return error.code;
    throw error;
  }
  throw new Error('no error');
}

describe('IpAddress', () => {
  it('reads and writes an IPv4 address', () => {
    const ip = IpAddress.parse(' 192.168.1.10 ');
    expect(ip.version).toBe(4);
    expect(ip.value).toBe(3232235786n);
    expect(ip.toString()).toBe('192.168.1.10');
  });

  it.each(['256.1.1.1', '1.2.3', '1.2.3.4.5', '01.2.3.4', '1..2.3', 'a.b.c.d', '1.2.3.-4'])(
    'refuses the IPv4 address %s',
    (text) => {
      expect(codeOf(() => IpAddress.parse(text))).toBe('invalid-ipv4');
    },
  );

  it.each([
    ['2001:DB8:0:0:0:0:0:1', '2001:db8::1'],
    ['2001:0db8:0000:0000:0001:0000:0000:0001', '2001:db8::1:0:0:1'],
    ['2001:db8:0:1:1:1:1:1', '2001:db8:0:1:1:1:1:1'],
    ['2001:db8:0:0:1:0:0:0', '2001:db8:0:0:1::'],
    ['::', '::'],
    ['::1', '::1'],
    ['1::', '1::'],
    ['1:2:3:4:5:6:7::', '1:2:3:4:5:6:7:0'],
    ['[fe80::1]', 'fe80::1'],
    ['::ffff:192.0.2.1', '::ffff:192.0.2.1'],
    ['::FFFF:c000:0201', '::ffff:192.0.2.1'],
    ['64:ff9b::192.0.2.33', '64:ff9b::c000:221'],
  ])('writes the IPv6 address %s as %s (RFC 5952)', (text, expected) => {
    const ip = IpAddress.parse(text);
    expect(ip.version).toBe(6);
    expect(ip.toString()).toBe(expected);
  });

  it('writes an IPv6 address in full', () => {
    expect(IpAddress.parse('2001:db8::1').toExpanded()).toBe(
      '2001:0db8:0000:0000:0000:0000:0000:0001',
    );
    expect(IpAddress.parse('10.0.0.1').toExpanded()).toBe('10.0.0.1');
  });

  it.each([
    '1::2::3',
    '12345::',
    ':1:2:3:4:5:6:7',
    '1:2:3:4:5:6:7:8:9',
    '1:2:3:4:5:6:7',
    'g::1',
    'fe80::1%eth0',
    '::1.2.3',
    '1.2.3.4::',
    '1:2:3:4:5:6:7:1.2.3.4',
    '1:',
  ])('refuses the IPv6 address %s', (text) => {
    expect(codeOf(() => IpAddress.parse(text))).toBe('invalid-ipv6');
  });

  it('says when nothing is typed', () => {
    expect(codeOf(() => IpAddress.parse('  '))).toBe('empty');
  });
});

describe('IpNetwork', () => {
  it('computes an IPv4 subnet from an address and its prefix', () => {
    const net = IpNetwork.parse('192.168.1.10/24');
    expect(net.address.toString()).toBe('192.168.1.10');
    expect(net.prefix).toBe(24);
    expect(net.toString()).toBe('192.168.1.0/24');
    expect(net.network.toString()).toBe('192.168.1.0');
    expect(net.broadcast?.toString()).toBe('192.168.1.255');
    expect(net.firstHost.toString()).toBe('192.168.1.1');
    expect(net.lastHost.toString()).toBe('192.168.1.254');
    expect(net.size).toBe(256n);
    expect(net.hostCount).toBe(254n);
    expect(net.mask.toString()).toBe('255.255.255.0');
    expect(net.wildcard.toString()).toBe('0.0.0.255');
  });

  it.each([
    ['10.1.2.3 255.255.0.0', '10.1.0.0/16'],
    ['10.1.2.3/255.255.240.0', '10.1.0.0/20'],
    ['10.1.2.3 0.0.0.63', '10.1.2.0/26'],
    ['10.1.2.3', '10.1.2.3/32'],
    ['0.0.0.0/0', '0.0.0.0/0'],
    ['2001:db8::1', '2001:db8::1/128'],
    [' 2001:DB8:0:0:8::/48 ', '2001:db8::/48'],
  ])('reads %s as %s', (text, expected) => {
    expect(IpNetwork.parse(text).toString()).toBe(expected);
  });

  it('counts both addresses of a /31 and the only one of a /32 as hosts (RFC 3021)', () => {
    const link = IpNetwork.parse('10.0.0.1/31');
    expect(link.broadcast).toBeUndefined();
    expect(link.firstHost.toString()).toBe('10.0.0.0');
    expect(link.lastHost.toString()).toBe('10.0.0.1');
    expect(link.hostCount).toBe(2n);
    const single = IpNetwork.parse('10.0.0.1/32');
    expect(single.hostCount).toBe(1n);
    expect(single.firstHost.toString()).toBe('10.0.0.1');
  });

  it('computes an IPv6 subnet, every address a host', () => {
    const net = IpNetwork.parse('2001:db8:abcd:12::1/64');
    expect(net.network.toString()).toBe('2001:db8:abcd:12::');
    expect(net.last.toString()).toBe('2001:db8:abcd:12:ffff:ffff:ffff:ffff');
    expect(net.broadcast).toBeUndefined();
    expect(net.firstHost.toString()).toBe('2001:db8:abcd:12::');
    expect(net.size).toBe(2n ** 64n);
    expect(net.hostCount).toBe(2n ** 64n);
    expect(net.mask.toString()).toBe('ffff:ffff:ffff:ffff::');
  });

  it.each([
    ['10.0.0.0/33', 'invalid-prefix'],
    ['10.0.0.0/', 'invalid-prefix'],
    ['10.0.0.0/-1', 'invalid-prefix'],
    ['10.0.0.0/2x', 'invalid-prefix'],
    ['::/129', 'invalid-prefix'],
    ['10.0.0.0 255.0.255.0', 'invalid-mask'],
    ['10.0.0.0 0.255.0.255', 'invalid-mask'],
    ['::1 255.255.255.0', 'mixed-versions'],
    ['10.0.0.0 ffff::', 'mixed-versions'],
    ['10.0.0.300/8', 'invalid-ipv4'],
    ['', 'empty'],
  ])('refuses %s (%s)', (text, code) => {
    expect(codeOf(() => IpNetwork.parse(text))).toBe(code);
  });

  it('tells whether it holds an address', () => {
    const net = IpNetwork.parse('172.16.0.0/12');
    expect(net.contains(IpAddress.parse('172.31.255.255'))).toBe(true);
    expect(net.contains(IpAddress.parse('172.32.0.0'))).toBe(false);
    expect(net.contains(IpAddress.parse('::ffff:172.16.0.1'))).toBe(false);
  });
});

describe('ipKindOf', () => {
  it.each([
    ['10.20.30.40', 'private', '10.0.0.0/8', 'RFC 1918'],
    ['172.31.0.1', 'private', '172.16.0.0/12', 'RFC 1918'],
    ['192.168.1.10', 'private', '192.168.0.0/16', 'RFC 1918'],
    ['127.0.0.1', 'loopback', '127.0.0.0/8', 'RFC 1122'],
    ['169.254.10.1', 'link-local', '169.254.0.0/16', 'RFC 3927'],
    ['100.64.0.1', 'cgnat', '100.64.0.0/10', 'RFC 6598'],
    ['224.0.0.251', 'multicast', '224.0.0.0/4', 'RFC 5771'],
    ['198.51.100.7', 'documentation', '198.51.100.0/24', 'RFC 5737'],
    ['198.18.0.1', 'benchmarking', '198.18.0.0/15', 'RFC 2544'],
    ['0.0.0.0', 'unspecified', '0.0.0.0/32', 'RFC 1122'],
    ['0.1.2.3', 'this-network', '0.0.0.0/8', 'RFC 1122'],
    ['255.255.255.255', 'broadcast', '255.255.255.255/32', 'RFC 919'],
    ['240.0.0.1', 'reserved', '240.0.0.0/4', 'RFC 1112'],
    ['8.8.8.8', 'public', undefined, undefined],
    ['::', 'unspecified', '::/128', 'RFC 4291'],
    ['::1', 'loopback', '::1/128', 'RFC 4291'],
    ['::ffff:10.0.0.1', 'ipv4-mapped', '::ffff:0.0.0.0/96', 'RFC 4291'],
    ['64:ff9b::1.2.3.4', 'nat64', '64:ff9b::/96', 'RFC 6052'],
    ['2001:db8::1', 'documentation', '2001:db8::/32', 'RFC 3849'],
    ['3fff::1', 'documentation', '3fff::/20', 'RFC 9637'],
    ['2001::1', 'teredo', '2001::/32', 'RFC 4380'],
    ['2002:c000:204::1', '6to4', '2002::/16', 'RFC 3056'],
    ['fd12:3456::1', 'ula', 'fc00::/7', 'RFC 4193'],
    ['fe80::1', 'link-local', 'fe80::/10', 'RFC 4291'],
    ['ff02::1', 'multicast', 'ff00::/8', 'RFC 4291'],
    ['2606:4700::1111', 'public', undefined, undefined],
    ['4000::1', 'reserved', undefined, undefined],
  ])('%s is %s', (text, kind, block, rfc) => {
    const info = ipKindOf(IpAddress.parse(text));
    expect(info.kind).toBe(kind);
    expect(info.block?.toString()).toBe(block);
    expect(info.rfc).toBe(rfc);
  });

  it.each([
    ['10.0.0.1', 'A'],
    ['127.255.255.255', 'A'],
    ['128.0.0.0', 'B'],
    ['191.255.0.1', 'B'],
    ['192.0.0.1', 'C'],
    ['223.1.1.1', 'C'],
    ['224.0.0.1', 'D'],
    ['240.0.0.1', 'E'],
  ])('%s is of the old class %s', (text, letter) => {
    expect(ipv4ClassOf(IpAddress.parse(text))).toBe(letter);
  });

  it('gives IPv6 no class', () => {
    expect(ipv4ClassOf(IpAddress.parse('::1'))).toBeUndefined();
  });
});

describe('splitting a network', () => {
  const texts = (list: readonly IpNetwork[]): string[] => list.map((net) => net.toString());

  it('splits a /24 into four /26, from its network address', () => {
    const split = IpNetwork.parse('192.168.0.77/24').split(26);
    expect(split.total).toBe(4n);
    expect(texts(split.subnets)).toEqual([
      '192.168.0.0/26',
      '192.168.0.64/26',
      '192.168.0.128/26',
      '192.168.0.192/26',
    ]);
  });

  it('finds the prefix that gives at least the number of subnets asked for', () => {
    const net = IpNetwork.parse('192.168.0.0/24');
    expect(net.prefixForCount(1)).toBe(24);
    expect(net.prefixForCount(3)).toBe(26);
    expect(net.prefixForCount(4)).toBe(26);
    expect(net.prefixForCount(5)).toBe(27);
    expect(net.prefixForCount(256)).toBe(32);
  });

  it('lists the first subnets only, but counts them all', () => {
    const split = IpNetwork.parse('10.0.0.0/8').split(24, 1024);
    expect(split.total).toBe(65536n);
    expect(split.subnets).toHaveLength(1024);
    expect(split.subnets.at(-1)?.toString()).toBe('10.3.255.0/24');
  });

  it('splits IPv6 networks too', () => {
    const split = IpNetwork.parse('2001:db8::/32').split(48, 2);
    expect(split.total).toBe(65536n);
    expect(texts(split.subnets)).toEqual(['2001:db8::/48', '2001:db8:1::/48']);
    expect(IpNetwork.parse('::/0').split(128, 1).total).toBe(2n ** 128n);
  });

  it.each([
    [() => IpNetwork.parse('10.0.0.0/24').split(23)],
    [() => IpNetwork.parse('10.0.0.0/24').split(33)],
    [() => IpNetwork.parse('10.0.0.0/24').split(25.5)],
    [() => IpNetwork.parse('10.0.0.0/24').prefixForCount(0)],
    [() => IpNetwork.parse('10.0.0.0/24').prefixForCount(257)],
  ])('refuses a split the network cannot give (%#)', (run) => {
    expect(codeOf(run)).toBe('invalid-split');
  });
});

describe('rangeToCidrs', () => {
  const cidrs = (start: string, end: string): string[] =>
    rangeToCidrs(IpAddress.parse(start), IpAddress.parse(end)).map((net) => net.toString());

  it('covers a range with the fewest blocks', () => {
    expect(cidrs('192.168.1.10', '192.168.1.20')).toEqual([
      '192.168.1.10/31',
      '192.168.1.12/30',
      '192.168.1.16/30',
      '192.168.1.20/32',
    ]);
    expect(cidrs('10.0.0.0', '10.0.0.0')).toEqual(['10.0.0.0/32']);
    expect(cidrs('0.0.0.0', '255.255.255.255')).toEqual(['0.0.0.0/0']);
    expect(cidrs('10.0.0.0', '10.0.255.255')).toEqual(['10.0.0.0/16']);
  });

  it('covers an IPv6 range', () => {
    expect(cidrs('::1', '::ff')).toEqual([
      '::1/128',
      '::2/127',
      '::4/126',
      '::8/125',
      '::10/124',
      '::20/123',
      '::40/122',
      '::80/121',
    ]);
    expect(cidrs('::', 'ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff')).toEqual(['::/0']);
  });

  it('refuses a range backwards or of two versions', () => {
    expect(codeOf(() => cidrs('10.0.0.2', '10.0.0.1'))).toBe('reversed-range');
    expect(codeOf(() => cidrs('10.0.0.1', '::1'))).toBe('mixed-versions');
  });
});

describe('the forms of an address', () => {
  it('writes an IPv4 address in decimal, hex, binary, IPv6 and reverse DNS', () => {
    const ip = IpAddress.parse('192.168.1.10');
    expect(ip.toDecimal()).toBe('3232235786');
    expect(ip.toHex()).toBe('0xC0A8010A');
    expect(ip.toBinary()).toBe('11000000.10101000.00000001.00001010');
    expect(ip.toMapped().toString()).toBe('::ffff:192.168.1.10');
    expect(ip.toMapped().toExpanded()).toBe('0000:0000:0000:0000:0000:ffff:c0a8:010a');
    expect(ip.toReverseDns()).toBe('10.1.168.192.in-addr.arpa');
    expect(ip.mappedIpv4()).toBeUndefined();
  });

  it('writes an IPv6 address in decimal, hex, binary and reverse DNS', () => {
    const ip = IpAddress.parse('2001:db8::1');
    expect(ip.toDecimal()).toBe('42540766411282592856903984951653826561');
    expect(ip.toHex()).toBe('0x20010DB8000000000000000000000001');
    expect(ip.toBinary()).toBe(
      `0010000000000001:0000110110111000:${'0000000000000000:'.repeat(5)}0000000000000001`,
    );
    expect(ip.toReverseDns()).toBe(
      '1.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.8.b.d.0.1.0.0.2.ip6.arpa',
    );
    expect(ip.toMapped()).toBe(ip);
    expect(IpAddress.parse('::ffff:10.0.0.1').mappedIpv4()?.toString()).toBe('10.0.0.1');
  });
});

describe('parseAnyForm', () => {
  it.each([
    ['192.168.1.10', '192.168.1.10'],
    ['3232235786', '192.168.1.10'],
    ['0xC0A8010A', '192.168.1.10'],
    ['0xc0a8010a', '192.168.1.10'],
    ['11000000.10101000.00000001.00001010', '192.168.1.10'],
    ['11000000101010000000000100001010', '192.168.1.10'],
    ['0b11000000101010000000000100001010', '192.168.1.10'],
    ['0', '0.0.0.0'],
    ['4294967295', '255.255.255.255'],
    ['4294967296', '::1:0:0'],
    ['0x20010DB8000000000000000000000001', '2001:db8::1'],
    ['42540766411282592856903984951653826561', '2001:db8::1'],
    ['2001:0db8::0001', '2001:db8::1'],
    ['10.1.168.192.in-addr.arpa', '192.168.1.10'],
    ['1.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.8.b.d.0.1.0.0.2.ip6.arpa.', '2001:db8::1'],
  ])('reads %s as %s', (text, expected) => {
    expect(parseAnyForm(text).toString()).toBe(expected);
  });

  it.each([
    '',
    'hello',
    '340282366920938463463374607431768211456',
    '0x1FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF',
    '0b2',
    '1.2.3.in-addr.arpa',
    '1.2.ip6.arpa',
  ])('refuses %s', (text) => {
    expect(['empty', 'invalid-address']).toContain(codeOf(() => parseAnyForm(text)));
  });

  it('keeps the message of a form that is almost right', () => {
    expect(codeOf(() => parseAnyForm('300.1.1.1'))).toBe('invalid-ipv4');
    expect(codeOf(() => parseAnyForm('1::2::3'))).toBe('invalid-ipv6');
  });
});

describe('IpAddress.of', () => {
  it('builds an address from its number, and refuses a number out of range', () => {
    expect(IpAddress.of(4, 0x7f000001n).toString()).toBe('127.0.0.1');
    expect(() => IpAddress.of(4, 1n << 32n)).toThrow(RangeError);
    expect(() => IpAddress.of(6, -1n)).toThrow(RangeError);
  });
});
