import { IpAddress } from './IpAddress';
import { IpError } from './IpError';
import { IpNetwork } from './IpNetwork';

/**
 * The fewest CIDR blocks that cover the addresses from `start` to `end`, both included, in
 * order. At each step, the largest block that starts there, is aligned and does not go past
 * the end: at most 2 × bits − 2 blocks, 254 for IPv6.
 */
export function rangeToCidrs(start: IpAddress, end: IpAddress): IpNetwork[] {
  if (start.version !== end.version) {
    throw new IpError('mixed-versions', `${start.toString()} and ${end.toString()} differ`);
  }
  if (start.value > end.value) {
    throw new IpError('reversed-range', `${start.toString()} comes after ${end.toString()}`);
  }
  const bits = start.bits;
  const blocks: IpNetwork[] = [];
  let current = start.value;
  while (current <= end.value) {
    // The largest aligned block at `current`: as many host bits as trailing zeros…
    let hostBits = 0;
    while (hostBits < bits && ((current >> BigInt(hostBits)) & 1n) === 0n) hostBits += 1;
    // …but no larger than what is left of the range.
    while (current + (1n << BigInt(hostBits)) - 1n > end.value) hostBits -= 1;
    blocks.push(IpNetwork.of(IpAddress.of(start.version, current), bits - hostBits));
    current += 1n << BigInt(hostBits);
  }
  return blocks;
}
