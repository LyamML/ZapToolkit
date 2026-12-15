import type { Locale } from '../../app/i18n/Locale';

/** A contrast ratio as a number of the language, two decimals at most: 4.47, or 4,47. */
export function ratioText(ratio: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(ratio);
}

/** An APCA Lc to one decimal, negative with a true minus sign: 63.1 or −68.5. */
export function lcText(lc: number, locale: Locale): string {
  const text = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(Math.abs(lc));
  return lc < 0 && Number.parseFloat(text) !== 0 ? `−${text}` : text;
}
