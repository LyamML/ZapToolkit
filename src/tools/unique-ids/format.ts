const SUPERSCRIPTS = '⁰¹²³⁴⁵⁶⁷⁸⁹';

function superscript(n: number): string {
  return Array.from(String(n), (digit) => SUPERSCRIPTS[Number(digit)] ?? digit).join('');
}

/**
 * A large count, short: « 9.3K », « 2.7 billion » up to the trillions, then « 3.3 × 10¹⁷ »,
 * as no word says it plainly beyond.
 */
export function formatCount(count: number, locale: string): string {
  if (count < 1e15) {
    return new Intl.NumberFormat(locale, {
      notation: 'compact',
      compactDisplay: 'long',
      maximumSignificantDigits: 2,
    }).format(count);
  }
  const exponent = Math.floor(Math.log10(count));
  const mantissa = count / 10 ** exponent;
  const shown = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(mantissa);
  // A mantissa rounded up to 10 moves to the next power.
  return shown === new Intl.NumberFormat(locale).format(10)
    ? `10${superscript(exponent + 1)}`
    : `${shown} × 10${superscript(exponent)}`;
}

/** Bits of one ID, with one decimal when they are not whole. */
export function formatBits(bits: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(bits);
}

/** The time inside an ID, to the millisecond, in the visitor's time zone. */
export function formatTime(time: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    fractionalSecondDigits: 3,
    timeZoneName: 'short',
  }).format(time);
}
