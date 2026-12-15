import { ZapError } from '../shared/ZapError';

export type IpErrorCode =
  /** Nothing was typed. */
  | 'empty'
  /** Four numbers from 0 to 255 were expected. */
  | 'invalid-ipv4'
  /** Eight groups of hexadecimal digits, `::` once at most, were expected. */
  | 'invalid-ipv6'
  /** Neither an IPv4 nor an IPv6 address, in any form the converter reads. */
  | 'invalid-address'
  /** A prefix length outside 0–32 (IPv4) or 0–128 (IPv6). */
  | 'invalid-prefix'
  /** A mask whose ones are not all on the left (nor a wildcard whose zeros are). */
  | 'invalid-mask'
  /** An IPv4 and an IPv6 address where both must be of the same version. */
  | 'mixed-versions'
  /** The start of a range comes after its end. */
  | 'reversed-range'
  /** Subnets smaller than the network, or more than it can hold, were asked for. */
  | 'invalid-split';

/** Error raised by the IP engine. The UI turns its `code` into a message. */
export class IpError extends ZapError {
  declare readonly code: IpErrorCode;

  constructor(code: IpErrorCode, message: string) {
    super(message, code);
  }
}
