import { IpAddress } from './IpAddress';
import { IpError } from './IpError';

const MAX_IPV4 = 0xffffffffn;
const MAX_IPV6 = (1n << 128n) - 1n;

/** The address of a number: IPv4 up to 2^32 − 1, IPv6 beyond. */
function ofNumber(value: bigint, text: string): IpAddress {
  if (value > MAX_IPV6) throw invalidAddress(text);
  return IpAddress.of(value > MAX_IPV4 ? 6 : 4, value);
}

function invalidAddress(text: string): IpError {
  return new IpError('invalid-address', `"${text}" is not an address in any known form`);
}

/**
 * Reads an address in any form the converter writes: dotted or colon notation, a decimal
 * number, hexadecimal after `0x`, binary (after `0b`, in 32 or 128 digits, or in four dotted
 * octets), or a reverse DNS name. Exactly 32 or 128 zeros and ones are read as binary, not
 * as a decimal number.
 */
export function parseAnyForm(text: string): IpAddress {
  const trimmed = text.trim().replace(/\.$/, '');
  if (trimmed === '') throw new IpError('empty', 'No address');
  const lower = trimmed.toLowerCase();
  if (lower.endsWith('.in-addr.arpa')) {
    const parts = lower.slice(0, -'.in-addr.arpa'.length).split('.');
    if (parts.length !== 4) throw invalidAddress(text);
    return IpAddress.parse(parts.reverse().join('.'));
  }
  if (lower.endsWith('.ip6.arpa')) {
    const nibbles = lower.slice(0, -'.ip6.arpa'.length).split('.');
    if (nibbles.length !== 32 || !nibbles.every((nibble) => /^[0-9a-f]$/.test(nibble))) {
      throw invalidAddress(text);
    }
    return IpAddress.of(6, BigInt(`0x${nibbles.reverse().join('')}`));
  }
  if (/^[01]{8}(\.[01]{8}){3}$/.test(trimmed)) {
    return IpAddress.of(4, BigInt(`0b${trimmed.replaceAll('.', '')}`));
  }
  if (/^[01]{32}$|^[01]{128}$/.test(trimmed)) {
    return IpAddress.of(trimmed.length === 32 ? 4 : 6, BigInt(`0b${trimmed}`));
  }
  if (/^0b[01]{1,128}$/i.test(trimmed) || /^0x[0-9a-f]{1,32}$/i.test(trimmed)) {
    return ofNumber(BigInt(lower), text);
  }
  if (/^\d{1,39}$/.test(trimmed)) return ofNumber(BigInt(trimmed), text);
  if (/^[\d.]+$|:/.test(trimmed)) return IpAddress.parse(trimmed);
  throw invalidAddress(text);
}
