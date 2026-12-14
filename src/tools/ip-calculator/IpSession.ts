import { IpAddress } from '../../engines/ip/IpAddress';
import { parseAnyForm } from '../../engines/ip/IpConverter';
import { IpError, type IpErrorCode } from '../../engines/ip/IpError';
import { ipKindOf, ipv4ClassOf, type IpKindInfo } from '../../engines/ip/IpKind';
import { IpNetwork } from '../../engines/ip/IpNetwork';
import { rangeToCidrs } from '../../engines/ip/IpRange';
import type { Store } from '../../ui/store';

/** The five things the tool does, one tab each. */
export type IpMode = 'subnet' | 'split' | 'range' | 'convert' | 'contains';

export const IP_MODES: readonly IpMode[] = ['subnet', 'split', 'range', 'convert', 'contains'];

/** The entry points: a mode, or the subnet mode opened on IPv6. */
export type IpPreset = IpMode | 'ipv6';

export const IP_PRESETS: readonly IpPreset[] = [...IP_MODES, 'ipv6'];

/** Subnets listed at most: the total is still counted exactly. */
export const SPLIT_LIMIT = 1024;

export const IPV4_EXAMPLE = '192.168.1.10/24';
export const IPV6_EXAMPLE = '2001:db8:abcd:12::1/64';

type Result<T> = ({ readonly ok: true } & T) | { readonly ok: false; readonly error: IpErrorCode };

export type SubnetResult = Result<{
  readonly network: IpNetwork;
  readonly kind: IpKindInfo;
  readonly ipClass: 'A' | 'B' | 'C' | 'D' | 'E' | undefined;
}>;

export type SplitBy = 'count' | 'prefix';

export type SplitResult = Result<{
  readonly network: IpNetwork;
  readonly prefix: number;
  readonly subnets: readonly IpNetwork[];
  readonly total: bigint;
}>;

export type RangeResult = Result<{ readonly cidrs: readonly IpNetwork[] }>;

export type ConvertResult = Result<{ readonly ip: IpAddress }>;

export type ContainsResult = Result<{
  readonly ip: IpAddress;
  readonly network: IpNetwork;
  readonly inside: boolean;
}>;

export interface IpState {
  readonly mode: IpMode;
  readonly subnet: { readonly input: string; readonly result: SubnetResult };
  readonly split: {
    readonly input: string;
    readonly by: SplitBy;
    readonly count: number;
    readonly prefix: number;
    readonly result: SplitResult;
  };
  readonly range: { readonly start: string; readonly end: string; readonly result: RangeResult };
  readonly convert: { readonly input: string; readonly result: ConvertResult };
  readonly contains: {
    readonly address: string;
    readonly network: string;
    readonly result: ContainsResult;
  };
}

/** Runs `compute`; an error of the IP engine becomes its code. */
function attempt<T>(compute: () => T): Result<T> {
  try {
    return { ok: true, ...compute() };
  } catch (error) {
    if (error instanceof IpError) return { ok: false, error: error.code };
    throw error;
  }
}

function subnetOf(input: string): SubnetResult {
  return attempt(() => {
    const network = IpNetwork.parse(input);
    return {
      network,
      kind: ipKindOf(network.address),
      ipClass: ipv4ClassOf(network.address),
    };
  });
}

function splitOf(state: Omit<IpState['split'], 'result'>): SplitResult {
  return attempt(() => {
    const network = IpNetwork.parse(state.input);
    const prefix = state.by === 'count' ? network.prefixForCount(state.count) : state.prefix;
    const { subnets, total } = network.split(prefix, SPLIT_LIMIT);
    return { network, prefix, subnets, total };
  });
}

function rangeOf(start: string, end: string): RangeResult {
  return attempt(() => ({ cidrs: rangeToCidrs(IpAddress.parse(start), IpAddress.parse(end)) }));
}

function convertOf(input: string): ConvertResult {
  return attempt(() => ({ ip: parseAnyForm(input) }));
}

function containsOf(address: string, networkText: string): ContainsResult {
  return attempt(() => {
    const ip = IpAddress.parse(address);
    const network = IpNetwork.parse(networkText);
    return { ip, network, inside: network.contains(ip) };
  });
}

/**
 * The state of the IP calculator: what is typed in each mode and what it gives. Each mode
 * keeps its own text when another is shown. Nothing is stored, nothing goes in the address.
 */
export class IpSession implements Store<IpState> {
  readonly #listeners = new Set<() => void>();
  #state: IpState;

  constructor(preset: IpPreset) {
    const subnetInput = preset === 'ipv6' ? IPV6_EXAMPLE : IPV4_EXAMPLE;
    const split = { input: '192.168.0.0/24', by: 'count' as const, count: 4, prefix: 26 };
    this.#state = {
      mode: preset === 'ipv6' ? 'subnet' : preset,
      subnet: { input: subnetInput, result: subnetOf(subnetInput) },
      split: { ...split, result: splitOf(split) },
      range: {
        start: '192.168.1.10',
        end: '192.168.1.20',
        result: rangeOf('192.168.1.10', '192.168.1.20'),
      },
      convert: { input: '192.168.1.10', result: convertOf('192.168.1.10') },
      contains: {
        address: '192.168.1.10',
        network: '192.168.0.0/16',
        result: containsOf('192.168.1.10', '192.168.0.0/16'),
      },
    };
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  getState(): IpState {
    return this.#state;
  }

  setMode(mode: IpMode): void {
    if (mode !== this.#state.mode) this.#set({ mode });
  }

  /** Another address of the tool was opened: its mode, and IPv6 for the IPv6 page. */
  applyPreset(preset: IpPreset): void {
    if (preset !== 'ipv6') {
      this.setMode(preset);
      return;
    }
    this.setMode('subnet');
    const { subnet } = this.#state;
    if (!(subnet.result.ok && subnet.result.network.version === 6)) {
      this.setSubnetInput(IPV6_EXAMPLE);
    }
  }

  setSubnetInput(input: string): void {
    if (input === this.#state.subnet.input) return;
    this.#set({ subnet: { input, result: subnetOf(input) } });
  }

  /** The address typed with another prefix; nothing to move when the text does not read. */
  setSubnetPrefix(prefix: number): void {
    const { result } = this.#state.subnet;
    if (!result.ok) return;
    this.setSubnetInput(`${result.network.address.toString()}/${String(prefix)}`);
  }

  setSplitInput(input: string): void {
    this.#updateSplit({ input });
  }

  setSplitBy(by: SplitBy): void {
    this.#updateSplit({ by });
  }

  setSplitCount(count: number): void {
    this.#updateSplit({ count });
  }

  setSplitPrefix(prefix: number): void {
    this.#updateSplit({ prefix });
  }

  setRangeStart(start: string): void {
    const { end } = this.#state.range;
    this.#set({ range: { start, end, result: rangeOf(start, end) } });
  }

  setRangeEnd(end: string): void {
    const { start } = this.#state.range;
    this.#set({ range: { start, end, result: rangeOf(start, end) } });
  }

  setConvertInput(input: string): void {
    this.#set({ convert: { input, result: convertOf(input) } });
  }

  setContainsAddress(address: string): void {
    const { network } = this.#state.contains;
    this.#set({ contains: { address, network, result: containsOf(address, network) } });
  }

  setContainsNetwork(network: string): void {
    const { address } = this.#state.contains;
    this.#set({ contains: { address, network, result: containsOf(address, network) } });
  }

  #updateSplit(change: Partial<Omit<IpState['split'], 'result'>>): void {
    const { input, by, count, prefix } = this.#state.split;
    const next = { input, by, count, prefix, ...change };
    this.#set({ split: { ...next, result: splitOf(next) } });
  }

  #set(change: Partial<IpState>): void {
    this.#state = { ...this.#state, ...change };
    for (const listener of this.#listeners) {
      listener();
    }
  }
}
