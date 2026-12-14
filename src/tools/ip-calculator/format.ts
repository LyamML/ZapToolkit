const SUPERSCRIPTS = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** A count of addresses, grouped as the language groups digits: 18,446,744,073,709,551,616. */
export function formatCount(value: bigint | number, locale: string): string {
  return new Intl.NumberFormat(locale).format(value);
}

/** `2⁶⁴`, for a count that is a power of two too long to read. */
export function powerOfTwo(exponent: number): string {
  const digits = String(exponent).replace(/\d/g, (digit) => SUPERSCRIPTS[Number(digit)] ?? '');
  return `2${digits}`;
}

/** A count of `2^exponent` addresses, with the power beside it once past a million. */
export function formatSize(exponent: number, locale: string): string {
  const count = formatCount(1n << BigInt(exponent), locale);
  return exponent > 20 ? `${count} (${powerOfTwo(exponent)})` : count;
}
