import { IpSession, SPLIT_LIMIT } from './IpSession';

describe('IpSession', () => {
  it('opens on a subnet example, already computed', () => {
    const session = new IpSession('subnet');
    const { mode, subnet } = session.getState();
    expect(mode).toBe('subnet');
    expect(subnet.result.ok && subnet.result.network.toString()).toBe('192.168.1.0/24');
  });

  it('opens the IPv6 page on an IPv6 example', () => {
    const session = new IpSession('ipv6');
    const { mode, subnet } = session.getState();
    expect(mode).toBe('subnet');
    expect(subnet.result.ok && subnet.result.network.version).toBe(6);
  });

  it('computes the subnet typed, and says what is wrong', () => {
    const session = new IpSession('subnet');
    session.setSubnetInput('10.1.2.3 255.255.0.0');
    const { result } = session.getState().subnet;
    expect(result.ok && result.network.toString()).toBe('10.1.0.0/16');
    expect(result.ok && result.kind.kind).toBe('private');
    session.setSubnetInput('10.1.2.300/8');
    expect(session.getState().subnet.result).toEqual({ ok: false, error: 'invalid-ipv4' });
  });

  it('moves the prefix of the address typed, as the slider does', () => {
    const session = new IpSession('subnet');
    session.setSubnetInput('10.1.2.3 255.255.0.0');
    session.setSubnetPrefix(20);
    expect(session.getState().subnet.input).toBe('10.1.2.3/20');
    session.setSubnetInput('nonsense');
    session.setSubnetPrefix(8);
    expect(session.getState().subnet.input).toBe('nonsense');
  });

  it('switches to the IPv6 example on the IPv6 page only when an IPv4 address is there', () => {
    const session = new IpSession('subnet');
    session.applyPreset('ipv6');
    const typed = session.getState().subnet.input;
    expect(typed).toContain(':');
    session.setSubnetInput('fd00::1/48');
    session.applyPreset('ipv6');
    expect(session.getState().subnet.input).toBe('fd00::1/48');
    session.applyPreset('split');
    expect(session.getState().mode).toBe('split');
  });

  it('splits by count or by prefix, and lists the first ones only', () => {
    const session = new IpSession('split');
    session.setSplitInput('10.0.0.0/8');
    session.setSplitCount(3);
    let { result } = session.getState().split;
    expect(result.ok && result.prefix).toBe(10);
    expect(result.ok && result.subnets.map(String)).toEqual([
      '10.0.0.0/10',
      '10.64.0.0/10',
      '10.128.0.0/10',
      '10.192.0.0/10',
    ]);
    session.setSplitBy('prefix');
    session.setSplitPrefix(24);
    result = session.getState().split.result;
    expect(result.ok && result.total).toBe(65536n);
    expect(result.ok && result.subnets).toHaveLength(SPLIT_LIMIT);
    session.setSplitPrefix(4);
    expect(session.getState().split.result).toEqual({ ok: false, error: 'invalid-split' });
  });

  it('turns a range into CIDR blocks', () => {
    const session = new IpSession('range');
    session.setRangeStart('192.168.1.10');
    session.setRangeEnd('192.168.1.20');
    const { result } = session.getState().range;
    expect(result.ok && result.cidrs.map(String)).toEqual([
      '192.168.1.10/31',
      '192.168.1.12/30',
      '192.168.1.16/30',
      '192.168.1.20/32',
    ]);
    session.setRangeEnd('192.168.1.1');
    expect(session.getState().range.result).toEqual({ ok: false, error: 'reversed-range' });
  });

  it('converts an address typed in any form', () => {
    const session = new IpSession('convert');
    session.setConvertInput('3232235786');
    const { result } = session.getState().convert;
    expect(result.ok && result.ip.toString()).toBe('192.168.1.10');
  });

  it('tells whether an address is in a network', () => {
    const session = new IpSession('contains');
    session.setContainsAddress('10.20.30.40');
    session.setContainsNetwork('10.0.0.0/8');
    let { result } = session.getState().contains;
    expect(result.ok && result.inside).toBe(true);
    session.setContainsNetwork('2001:db8::/32');
    result = session.getState().contains.result;
    expect(result.ok && result.inside).toBe(false);
    session.setContainsAddress('');
    expect(session.getState().contains.result).toEqual({ ok: false, error: 'empty' });
  });

  it('tells its listeners of each change, and stops when asked', () => {
    const session = new IpSession('subnet');
    const listener = vi.fn();
    const stop = session.subscribe(listener);
    session.setMode('convert');
    session.setMode('convert');
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    session.setMode('range');
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
